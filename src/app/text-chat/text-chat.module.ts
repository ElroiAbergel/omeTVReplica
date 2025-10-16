import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CardModule } from 'primeng/card';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { TextChatComponent } from './text-chat.component';

@NgModule({
  declarations: [TextChatComponent],
  imports: [CommonModule, FormsModule, CardModule, ButtonModule, InputTextModule],
  exports: [TextChatComponent]
})
export class TextChatModule {}


