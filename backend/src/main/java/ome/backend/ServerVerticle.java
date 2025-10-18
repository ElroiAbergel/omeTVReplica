package ome.backend;

import io.vertx.core.AbstractVerticle;
import io.vertx.core.Promise;
import io.vertx.core.http.ServerWebSocket;
import io.vertx.core.json.JsonArray;
import io.vertx.core.json.JsonObject;
import io.vertx.ext.mongo.MongoClient;
import io.vertx.ext.web.Router;
import io.vertx.ext.web.RoutingContext;
import io.vertx.ext.web.handler.BodyHandler;
import io.vertx.ext.web.handler.CorsHandler;
import org.mindrot.jbcrypt.BCrypt;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

public class ServerVerticle extends AbstractVerticle {

  private final Queue<String> waitingQueue = new ArrayDeque<>();
  private final Map<String, ServerWebSocket> connections = new ConcurrentHashMap<>();
  private final Map<String, String> partnerByUser = new ConcurrentHashMap<>();
  private MongoClient mongoClient;

  @Override
  public void start(Promise<Void> startPromise) {
    Router router = Router.router(vertx);

    // CORS + Body
    router.route().handler(
      CorsHandler.create(".*")
        .allowedMethod(io.vertx.core.http.HttpMethod.GET)
        .allowedMethod(io.vertx.core.http.HttpMethod.POST)
        .allowedMethod(io.vertx.core.http.HttpMethod.OPTIONS)
        .allowedHeader("Content-Type")
        .allowedHeader("Authorization")
    );
    router.route().handler(BodyHandler.create());

    // דוגמה
    router.post("/api/report").handler(ctx -> {
      JsonObject body = ctx.body().asJsonObject();
      System.out.println("Report received: " + body.encode());
      ctx.response().setStatusCode(202).end(new JsonObject().put("status", "accepted").encode());
    });

    // ראוטים של אימות
    router.post("/api/auth/register").handler(this::handleRegister);
    router.post("/api/auth/login").handler(this::handleLogin);

    // ראוט דיבאג לכתיבה ידנית ל-usersCalls
    router.post("/api/debug/log-call").handler(ctx -> {
      JsonObject b = ctx.body().asJsonObject();
      String uid = b.getString("userId");
      String name = b.getString("name");
      String email = b.getString("email");
      System.out.println("📥 /api/debug/log-call body=" + b.encode());
      logUserCallBy(uid, name, email);
      ctx.response().end(new JsonObject().put("ok", true).encode());
    });

    // === Mongo ===
    JsonObject config = new JsonObject()
      .put("connection_string", "mongodb://localhost:27017")
      .put("db_name", "usersOfOmegle");

    mongoClient = MongoClient.createShared(vertx, config);

    // Ping לא חוסם; אינדקסים רק אם הצליח
    mongoClient.runCommand("ping", new JsonObject().put("ping", 1))
      .onSuccess(v -> {
        System.out.println("✅ Mongo ping OK");
        ensureUsersUniqueEmailIndex();
        ensureUsersCallsIndexes();
      })
      .onFailure(e -> {
        System.out.println("⚠️ Mongo ping FAILED (server will still start): " + e.getMessage());
      });

    // === HTTP + WS ===  (תמיד עולה, גם אם Mongo נפל)
    vertx.createHttpServer()
      .webSocketHandler(this::handleWebSocket)
      .requestHandler(router)
      .listen(8080)
      .onSuccess(server -> {
        System.out.println("HTTP server started on port " + server.actualPort());
        startPromise.complete();
      })
      .onFailure(startPromise::fail);
  }
  // ==========================
  // WebSocket signaling
  // ==========================
  private void handleWebSocket(ServerWebSocket ws) {
    if (!"/ws".equals(ws.path())) { ws.reject(); return; }

    final String userId = UUID.randomUUID().toString();
    connections.put(userId, ws);
    ws.accept();

    System.out.println("[WS] Connected user=" + userId + " from=" + ws.remoteAddress());
    ws.textMessageHandler(text -> onMessage(userId, text));
    ws.closeHandler(v -> onClose(userId));

    tryMatch(userId);
  }

  private void onMessage(String userId, String text) {
    JsonObject msg = new JsonObject(text);
    String type = msg.getString("type");
    String to = msg.getString("to");
    String from = userId;

    System.out.println("[WS] Message type=" + type + " from=" + from + (to != null ? (" to=" + to) : ""));
    switch (type) {
      case "ready":
        tryMatch(userId);
        break;
      case "offer":
      case "answer":
      case "ice":
        forwardSignal(from, to, msg);
        break;
      case "next":
        disconnectPartner(userId);
        tryMatch(userId);
        break;
      default:
        // ignore
    }
  }

  private void forwardSignal(String from, String to, JsonObject payload) {
    if (to == null) return;
    ServerWebSocket peer = connections.get(to);
    if (peer != null && !peer.isClosed()) {
      JsonObject envelope = new JsonObject()
        .put("type", payload.getString("type"))
        .put("from", from)
        .put("data", payload.getValue("data"));
      peer.writeTextMessage(envelope.encode());
    }
  }

  private void tryMatch(String userId) {
    if (partnerByUser.containsKey(userId)) return;

    String peerId = null;
    while (!waitingQueue.isEmpty()) {
      String candidate = waitingQueue.poll();
      if (candidate != null && !Objects.equals(candidate, userId) && connections.containsKey(candidate)) {
        peerId = candidate; break;
      }
    }

    if (peerId == null) {
      waitingQueue.offer(userId);
      send(userId, new JsonObject().put("type", "queued"));
      System.out.println("[MATCH] Queued user=" + userId + ", waiting size=" + waitingQueue.size());
      return;
    }

    partnerByUser.put(userId, peerId);
    partnerByUser.put(peerId, userId);

    System.out.println("[MATCH] Matched " + userId + " <-> " + peerId);
    send(userId, new JsonObject().put("type", "matched").put("partnerId", peerId).put("initiator", true));
    send(peerId, new JsonObject().put("type", "matched").put("partnerId", userId).put("initiator", false));
  }

  private void disconnectPartner(String userId) {
    String partner = partnerByUser.remove(userId);
    if (partner != null) {
      partnerByUser.remove(partner);
      send(partner, new JsonObject().put("type", "partner_left"));
    }
    waitingQueue.remove(userId);
  }

  private void onClose(String userId) {
    connections.remove(userId);
    System.out.println("[WS] Disconnected user=" + userId);
    String partner = partnerByUser.remove(userId);
    if (partner != null) {
      partnerByUser.remove(partner);
      send(partner, new JsonObject().put("type", "partner_left"));
      System.out.println("[MATCH] Notified partner_left to=" + partner + " due to user=" + userId);
    }
    waitingQueue.remove(userId);
  }

  private void send(String userId, JsonObject payload) {
    ServerWebSocket ws = connections.get(userId);
    if (ws != null && !ws.isClosed()) ws.writeTextMessage(payload.encode());
  }

  // ==========================
  // Auth helpers + indexes
  // ==========================
  private static String normalizeEmail(String email) {
    return email == null ? null : email.trim().toLowerCase();
  }

  private static String hashPassword(String raw) {
    return BCrypt.hashpw(raw, BCrypt.gensalt(12)); // cost=12
  }

  private static boolean verifyPassword(String raw, String hash) {
    try { return BCrypt.checkpw(raw, hash); } catch (Exception e) { return false; }
  }

  private void ensureUsersUniqueEmailIndex() {
    JsonObject keys = new JsonObject().put("email", 1);
    JsonObject index = new JsonObject().put("key", keys).put("name", "uniq_email").put("unique", true);
    JsonObject cmd = new JsonObject().put("createIndexes", "users").put("indexes", new JsonArray().add(index));
    mongoClient.runCommand("createIndexes", cmd)
      .onSuccess(v -> System.out.println("✅ ensured unique index on users.email"))
      .onFailure(e -> System.out.println("⚠️ users.email index ensure failed: " + e.getMessage()));
  }

  private void ensureUsersCallsIndexes() {
    JsonArray indexes = new JsonArray()
      .add(new JsonObject()
        .put("key", new JsonObject().put("userId", 1).put("ts", -1))
        .put("name", "user_ts_desc"))
      .add(new JsonObject()
        .put("key", new JsonObject().put("ts", -1))
        .put("name", "ts_desc"));

    JsonObject cmd = new JsonObject()
      .put("createIndexes", "usersCalls")
      .put("indexes", indexes);

    mongoClient.runCommand("createIndexes", cmd)
      .onSuccess(v -> System.out.println("✅ ensured indexes on usersCalls"))
      .onFailure(e -> System.out.println("⚠️ usersCalls index ensure failed: " + e.getMessage()));
  }

  // ==========================
  // Login/Register + logging
  // ==========================
  private String extractId(JsonObject user) {
    if (user == null) return null;
    String id = user.getString("_id");
    if (id != null) return id;
    JsonObject oid = user.getJsonObject("_id");
    if (oid != null) {
      String v = oid.getString("$oid");
      if (v != null) return v;
    }
    return null;
  }

  private void logUserCallBy(String userId, String name, String email) {
    if (mongoClient == null) {
      System.out.println("❌ logUserCallBy: mongoClient is null");
      return;
    }
    if (userId == null || userId.isBlank()) {
      System.out.println("❌ logUserCallBy: userId is null/blank (name=" + name + ", email=" + email + ")");
      return;
    }
    DateTimeFormatter formatter = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    String formattedDateTime = LocalDateTime.now().format(formatter);

    JsonObject doc = new JsonObject()
      .put("userId", userId)
      .put("name",   name)
      .put("email",  email)
      .put("ts",     formattedDateTime);

    System.out.println("➡️  usersCalls.insert doc=" + doc.encode());

    mongoClient.insert("usersCalls", doc)
      .onSuccess(id -> System.out.println("✅ usersCalls.insert OK id=" + id))
      .onFailure(e  -> {
        System.out.println("❌ usersCalls.insert FAIL: " + e.getClass().getName() + " - " + e.getMessage());
        e.printStackTrace();
      });
  }

  private void handleRegister(RoutingContext ctx) {
    JsonObject body = ctx.body().asJsonObject();
    String name = body.getString("name");
    String email = normalizeEmail(body.getString("email"));
    String password = body.getString("password");

    if (email == null || email.isBlank() || password == null || password.length() < 4) {
      ctx.response().setStatusCode(400).end(new JsonObject()
        .put("error", "email_and_password_required").encode());
      return;
    }

    mongoClient.findOne("users", new JsonObject().put("email", email), new JsonObject())
      .onSuccess(existing -> {
        if (existing != null) {
          ctx.response().setStatusCode(409)
            .end(new JsonObject().put("error", "email_already_exists").encode());
          return;
        }

        JsonObject doc = new JsonObject()
          .put("email", email)
          .put("name",  name)
          .put("passwordHash", hashPassword(password))
          .put("createdAt", System.currentTimeMillis());

        mongoClient.insert("users", doc)
          .onSuccess(id -> {
            JsonObject safeUser = new JsonObject()
              .put("_id", id)
              .put("email", email)
              .put("name",  name);

            // אם אתה רוצה לרשום גם בהרשמה (כי אתה עושה auto-login בפרונט):
            // logUserCallBy(id, name, email);

            ctx.response().setStatusCode(201).end(safeUser.encode());
          })
          .onFailure(err -> {
            String msg = err.getMessage() != null ? err.getMessage() : "";
            int code = msg.contains("E11000") ? 409 : 500;
            ctx.response().setStatusCode(code).end(new JsonObject()
              .put("error", code == 409 ? "email_already_exists" : "server_error")
              .encode());
          });
      })
      .onFailure(err -> ctx.response().setStatusCode(500)
        .end(new JsonObject().put("error", "server_error").encode()));
  }

  private void handleLogin(RoutingContext ctx) {
    JsonObject body = ctx.body().asJsonObject();
    String email = normalizeEmail(body.getString("email"));
    String password = body.getString("password");

    System.out.println("📥 /api/auth/login body=" + body.encode());

    if (email == null || password == null) {
      ctx.response().setStatusCode(400).end(new JsonObject()
        .put("error", "email_and_password_required").encode());
      return;
    }

    mongoClient.findOne("users", new JsonObject().put("email", email), new JsonObject())
      .onSuccess(user -> {
        System.out.println("DBG user from DB: " + (user != null ? user.encode() : "null"));

        if (user == null) {
          ctx.response().setStatusCode(401).end(new JsonObject().put("error", "invalid_credentials").encode());
          return;
        }
        String hash = user.getString("passwordHash");
        if (!verifyPassword(password, hash)) {
          ctx.response().setStatusCode(401).end(new JsonObject().put("error", "invalid_credentials").encode());
          return;
        }

        // לוג כניסה
        String uid = extractId(user);
        System.out.println("uid=" + uid);
        logUserCallBy(uid, user.getString("name"), user.getString("email"));

        JsonObject res = new JsonObject()
          .put("ok", true)
          .put("user", new JsonObject()
            .put("_id", uid) // מחזירים סטרינג נקי
            .put("email", user.getString("email"))
            .put("name",  user.getString("name"))
          );

        ctx.response().setStatusCode(200).end(res.encode());
      })
      .onFailure(err -> {
        System.out.println("❌ /api/auth/login findOne FAILED: " + err.getMessage());
        ctx.response().setStatusCode(500).end(new JsonObject().put("error", "server_error").encode());
      });
  }
}
