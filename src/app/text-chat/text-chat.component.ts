import { Component, EventEmitter, Input, Output } from '@angular/core';
import { template } from './text-chat.html';
import { styles } from './text-chat.css';

@Component({
  selector: 'app-text-chat',
  template,
  styles
})
export class TextChatComponent {
  @Input() messages: string[] = [];
  @Input() connected = false;
  @Output() send = new EventEmitter<string>();

  input = '';

  onSend() {
    const text = this.input.trim();
    if (!text) return;
    this.send.emit(text);
    this.input = '';
  }
}


