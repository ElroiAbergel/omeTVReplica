package ome.backend;

import io.vertx.core.Vertx;

public class Main {
  public static void main(String[] args) {
    System.out.println("Booting Vert.x…");
    Vertx.vertx().deployVerticle(new ServerVerticle(), ar -> {
      if (ar.succeeded()) {
        System.out.println("✅ ServerVerticle deployed, deploymentId=" + ar.result());
      } else {
        System.out.println("❌ Failed to deploy ServerVerticle");
        ar.cause().printStackTrace();
      }
    });
  }
}
