import { Injectable, NgZone } from '@angular/core';
import { Subject } from 'rxjs';

export interface SignalMessage {
  type: 'matched' | 'queued' | 'partner_left' | 'offer' | 'answer' | 'ice';
  partnerId?: string;
  from?: string;
  data?: any;
  initiator?: boolean;
}

@Injectable({ providedIn: 'root' })
export class SignalingService {
  private socket?: WebSocket;
  private serverUrl = `ws://${location.hostname}:8080/ws`;
  private selfId?: string; // assigned server-side, implicit via connection
  partnerId?: string;

  readonly messages$ = new Subject<SignalMessage>();
  readonly open$ = new Subject<void>();
  readonly close$ = new Subject<void>();
  readonly error$ = new Subject<Event>();

  constructor(private zone: NgZone) {}

  connect() {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return;
    }
    console.log('[Signaling] Connecting to', this.serverUrl);
    this.socket = new WebSocket(this.serverUrl);
    this.socket.onopen = () => this.zone.run(() => this.open$.next());
    this.socket.onclose = () => this.zone.run(() => this.close$.next());
    this.socket.onerror = (e) => this.zone.run(() => {
      console.error('[Signaling] WebSocket error', e);
      this.error$.next(e);
    });
    this.socket.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        console.log('[Signaling] <=', msg);
        this.zone.run(() => this.handleIncoming(msg));
      } catch {}
    };
  }

  disconnect() {
    this.socket?.close();
    this.socket = undefined;
    this.partnerId = undefined;
  }

  isOpen(): boolean {
    return !!this.socket && this.socket.readyState === WebSocket.OPEN;
  }

  ready() {
    this.send({ type: 'ready' } as any);
  }

  next() {
    this.partnerId = undefined;
    this.send({ type: 'next' } as any);
  }

  sendOffer(to: string, sdp: RTCSessionDescriptionInit) {
    this.send({ type: 'offer', to, data: sdp } as any);
  }

  sendAnswer(to: string, sdp: RTCSessionDescriptionInit) {
    this.send({ type: 'answer', to, data: sdp } as any);
  }

  sendIce(to: string, candidate: RTCIceCandidateInit) {
    this.send({ type: 'ice', to, data: candidate } as any);
  }

  private send(obj: any) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    console.log('[Signaling] =>', obj);
    this.socket.send(JSON.stringify(obj));
  }

  private handleIncoming(raw: any) {
    const type = raw?.type as SignalMessage['type'];
    if (!type) return;
    if (type === 'matched') {
      this.partnerId = raw.partnerId;
    }
    this.messages$.next(raw as SignalMessage);
  }
}



