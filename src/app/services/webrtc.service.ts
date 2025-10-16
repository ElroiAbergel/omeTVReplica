import { Injectable, NgZone } from '@angular/core';
import { Subject } from 'rxjs';

export interface PeerEvents {
  onLocalStream: (stream: MediaStream) => void;
  onRemoteStream: (stream: MediaStream) => void;
}

@Injectable({ providedIn: 'root' })
export class WebrtcService {
  private pc?: RTCPeerConnection;
  private localStream?: MediaStream;
  private pendingRemoteCandidates: RTCIceCandidateInit[] = [];
  private remoteDescriptionSet = false;
  private dataChannel?: RTCDataChannel;
  readonly chatMessages$ = new Subject<string>();

  constructor(private zone: NgZone) {}

  async initPeer(events: PeerEvents) {
    this.pc = new RTCPeerConnection({
      iceServers: [{ urls: ['stun:stun.l.google.com:19302'] }],
    });

    this.localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
    events.onLocalStream(this.localStream);
    this.localStream.getTracks().forEach((t) => this.pc!.addTrack(t, this.localStream!));

    this.pc.ontrack = (ev) => {
      console.log('[WebRTC] ontrack', ev.streams?.[0]);
      const [stream] = ev.streams;
      if (stream) events.onRemoteStream(stream);
    };
    // Non-initiator receives data channel here
    this.pc.ondatachannel = (ev) => {
      console.log('[WebRTC] ondatachannel', ev.channel?.label);
      this.attachDataChannel(ev.channel);
    };
    this.pc.oniceconnectionstatechange = () => console.log('[WebRTC] iceConnectionState', this.pc?.iceConnectionState);
    this.pc.onconnectionstatechange = () => console.log('[WebRTC] connectionState', this.pc?.connectionState);

    return this.pc;
  }

  createChatChannel() {
    if (!this.pc) throw new Error('Peer not initialized');
    const dc = this.pc.createDataChannel('chat', { ordered: true });
    this.attachDataChannel(dc);
  }

  private attachDataChannel(dc: RTCDataChannel) {
    this.dataChannel = dc;
    dc.onopen = () => console.log('[WebRTC] DataChannel open');
    dc.onclose = () => console.log('[WebRTC] DataChannel close');
    dc.onerror = (e) => console.warn('[WebRTC] DataChannel error', e);
    dc.onmessage = (ev) => {
      try {
        const payload = JSON.parse(ev.data);
        if (payload?.type === 'chat' && typeof payload.text === 'string') {
          this.zone.run(() => this.chatMessages$.next(payload.text));
        }
      } catch {
        // Fallback raw text
        this.zone.run(() => this.chatMessages$.next(String(ev.data)));
      }
    };
  }

  sendChatMessage(text: string) {
    if (!this.dataChannel || this.dataChannel.readyState !== 'open') return false;
    const msg = JSON.stringify({ type: 'chat', text, ts: Date.now() });
    this.dataChannel.send(msg);
    return true;
  }

  getPeer(): RTCPeerConnection | undefined {
    return this.pc;
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    if (!this.pc) throw new Error('Peer not initialized');
    const offer = await this.pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: true } as any);
    await this.pc.setLocalDescription(offer);
    return offer;
  }

  async createAnswer(): Promise<RTCSessionDescriptionInit> {
    if (!this.pc) throw new Error('Peer not initialized');
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    return answer;
  }

  async setRemoteDescription(desc: RTCSessionDescriptionInit) {
    if (!this.pc) throw new Error('Peer not initialized');
    await this.pc.setRemoteDescription(new RTCSessionDescription(desc));
    this.remoteDescriptionSet = true;
    // Flush any buffered ICE candidates
    if (this.pendingRemoteCandidates.length) {
      console.log('[WebRTC] Applying buffered ICE candidates:', this.pendingRemoteCandidates.length);
      for (const c of this.pendingRemoteCandidates) {
        try {
          await this.pc.addIceCandidate(new RTCIceCandidate(c));
        } catch (e) {
          console.warn('[WebRTC] Failed to add buffered ICE candidate', e);
        }
      }
      this.pendingRemoteCandidates = [];
    }
  }

  async addIceCandidate(candidate: RTCIceCandidateInit) {
    if (!this.pc) throw new Error('Peer not initialized');
    if (!this.remoteDescriptionSet) {
      console.log('[WebRTC] Buffering ICE (no remoteDescription yet)');
      this.pendingRemoteCandidates.push(candidate);
      return;
    }
    await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
  }

  onIceCandidate(handler: (c: RTCIceCandidate) => void) {
    if (!this.pc) throw new Error('Peer not initialized');
    this.pc.onicecandidate = (ev) => {
      if (ev.candidate) handler(ev.candidate);
    };
  }

  close() {
    this.pc?.getSenders().forEach((s) => s.track?.stop());
    this.pc?.close();
    this.pc = undefined;
    this.pendingRemoteCandidates = [];
    this.remoteDescriptionSet = false;
    try { this.dataChannel?.close(); } catch {}
    this.dataChannel = undefined;
  }
}



