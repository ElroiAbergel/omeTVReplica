import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { ToggleButtonModule } from 'primeng/togglebutton';
import { InputTextModule } from 'primeng/inputtext';
import { TextChatModule } from '../text-chat/text-chat.module';
import { VideoChatComponent } from './video-chat.component';

const routes: Routes = [
  { path: '', component: VideoChatComponent }
];

@NgModule({
  declarations: [VideoChatComponent],
  imports: [
    CommonModule,
    FormsModule,
    RouterModule.forChild(routes),
    ButtonModule,
    CardModule,
    ToggleButtonModule,
    InputTextModule,
    TextChatModule
  ]
})
export class VideoChatModule {}


