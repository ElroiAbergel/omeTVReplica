import { Component, ElementRef, ViewChild, OnDestroy, OnInit } from '@angular/core';
import { SignalingService } from '../services/signaling.service';
import { WebrtcService } from '../services/webrtc.service';
import { template } from './video-chat.html';
import { styles } from './video-chat.css';

@Component({
  selector: 'app-video-chat',
  template,
  styles
})
export class VideoChatComponent implements OnInit, OnDestroy {
  @ViewChild('local', { static: true }) localRef!: ElementRef<HTMLVideoElement>;
  @ViewChild('remote', { static: true }) remoteRef!: ElementRef<HTMLVideoElement>;

  connected = false;
  status = 'Idle';
  remoteMuted = true;
  chatLog: string[] = [];
  chatInput = '';
  private peerReady = false;
  private chatSub?: import('rxjs').Subscription;

  constructor(private signaling: SignalingService, private rtc: WebrtcService) {}

  ngOnInit() {
    this.signaling.error$.subscribe(() => {
      this.status = 'Failed to connect to signaling. Is backend running?';
      this.connected = false;
    });
    this.signaling.messages$.subscribe(async (msg) => {
      switch (msg.type) {
        case 'queued':
          this.status = 'Waiting for a partner...';
          break;
        case 'matched':
          this.status = 'Matched! Establishing connection...';
          await this.preparePeer();
          this.rtc.onIceCandidate((c) => {
            const to = this.signaling.partnerId || msg.partnerId;
            if (to) this.signaling.sendIce(to, c.toJSON());
          });
          if (msg['initiator'] && (this.signaling.partnerId || msg.partnerId)) {
            // Initiator creates chat data channel before offer
            this.rtc.createChatChannel();
            const offer = await this.rtc.createOffer();
            const to = this.signaling.partnerId || msg.partnerId!;
            this.signaling.sendOffer(to, offer);
          }
          break;
        case 'offer':
          await this.preparePeer();
          await this.rtc.setRemoteDescription(msg.data!);
          this.rtc.onIceCandidate((c) => this.signaling.sendIce(msg.from!, c.toJSON()));
          const answer = await this.rtc.createAnswer();
          if (msg.from) {
            this.rtc.onIceCandidate((c) => this.signaling.sendIce(msg.from!, c.toJSON()));
            this.signaling.sendAnswer(msg.from, answer);
          }
          this.status = 'Connected';
          this.connected = true;
          break;
        case 'answer':
          await this.rtc.setRemoteDescription(msg.data!);
          this.status = 'Connected';
          this.connected = true;
          break;
        case 'ice':
          await this.rtc.addIceCandidate(msg.data!);
          break;
        case 'partner_left':
          this.status = 'Partner left';
          this.connected = false;
          this.resetPeer();
          break;
      }
    });
  }

  ngOnDestroy() {
    this.end();
  }

  async start() {
    this.signaling.connect();
    if (this.status === 'Connecting...') return;
    this.status = 'Connecting...';
    if (this.signaling.isOpen()) {
      this.signaling.ready();
    } else {
      const sub = this.signaling.open$.subscribe(() => {
        this.signaling.ready();
        sub.unsubscribe();
      });
    }
  }

  async next() {
    this.connected = false;
    this.status = 'Searching next...';
    this.resetPeer();
    this.signaling.next();
  }

  end() {
    this.connected = false;
    this.signaling.disconnect();
    this.resetPeer();
    this.status = 'Idle';
  }

  async report() {
    try {
      await fetch('http://localhost:8080/api/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'user_report', timestamp: Date.now() })
      });
      alert('Reported');
    } catch {}
  }

  private async preparePeer() {
    if (this.peerReady) return;
    await this.rtc.initPeer({
      onLocalStream: (s) => (this.localRef.nativeElement.srcObject = s),
      onRemoteStream: (s) => (this.remoteRef.nativeElement.srcObject = s),
    });
    this.chatSub?.unsubscribe();
    this.chatSub = this.rtc.chatMessages$.subscribe((m) => this.chatLog.push(m));
    this.peerReady = true;
  }

  private resetPeer() {
    this.rtc.close();
    if (this.localRef?.nativeElement) this.localRef.nativeElement.srcObject = null;
    if (this.remoteRef?.nativeElement) this.remoteRef.nativeElement.srcObject = null;
    this.chatLog = [];
    this.chatInput = '';
    this.chatSub?.unsubscribe();
    this.chatSub = undefined;
    this.peerReady = false;
  }

  sendChatFromChild(text: string) {
    const sent = this.rtc.sendChatMessage(text);
    if (sent) this.chatLog.push(`You: ${text}`);
  }
}



