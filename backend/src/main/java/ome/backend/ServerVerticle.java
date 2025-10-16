package ome.backend;

import io.vertx.core.AbstractVerticle;
import io.vertx.core.Promise;
import io.vertx.core.http.ServerWebSocket;
import io.vertx.core.json.JsonObject;
import io.vertx.ext.web.Router;
import io.vertx.ext.web.handler.BodyHandler;
import io.vertx.ext.web.handler.CorsHandler;

import java.util.ArrayDeque;
import java.util.Map;
import java.util.Objects;
import java.util.Queue;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public class ServerVerticle extends AbstractVerticle {

    private final Queue<String> waitingQueue = new ArrayDeque<>();
    private final Map<String, ServerWebSocket> connections = new ConcurrentHashMap<>();
    private final Map<String, String> partnerByUser = new ConcurrentHashMap<>();

    @Override
    public void start(Promise<Void> startPromise) {
        Router router = Router.router(vertx);
        router.route().handler(CorsHandler.create(".*").allowedHeader("*").allowedMethod(io.vertx.core.http.HttpMethod.GET).allowedMethod(io.vertx.core.http.HttpMethod.POST).allowedMethod(io.vertx.core.http.HttpMethod.OPTIONS));
        router.route().handler(BodyHandler.create());

        router.post("/api/report").handler(ctx -> {
            JsonObject body = ctx.body().asJsonObject();
            // For MVP, just log and 202
            System.out.println("Report received: " + body.encode());
            ctx.response().setStatusCode(202).end(new JsonObject().put("status", "accepted").encode());
        });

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

    private void handleWebSocket(ServerWebSocket ws) {
        if (!"/ws".equals(ws.path())) {
            ws.reject();
            return;
        }

        final String userId = UUID.randomUUID().toString();
        connections.put(userId, ws);

        ws.accept();

        System.out.println("[WS] Connected user=" + userId + " from=" + ws.remoteAddress());

        ws.textMessageHandler(text -> onMessage(userId, text));
        ws.closeHandler(v -> onClose(userId));

        // Upon connect, try to match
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
                // Client explicitly indicates readiness; try to match again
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
                // ignore unknown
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
        // Already paired
        if (partnerByUser.containsKey(userId)) return;

        // Find a waiting peer not equal to userId
        String peerId = null;
        while (!waitingQueue.isEmpty()) {
            String candidate = waitingQueue.poll();
            if (candidate != null && !Objects.equals(candidate, userId) && connections.containsKey(candidate)) {
                peerId = candidate;
                break;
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
        // Designate initiator as the userId who triggered this match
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
        if (ws != null && !ws.isClosed()) {
            ws.writeTextMessage(payload.encode());
        }
    }
}



