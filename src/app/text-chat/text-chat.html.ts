export const template = `
  <p-card header="Text Chat">
    <div class="flex flex-column gap-2" style="max-height: 200px; overflow: auto;">
      <div *ngFor="let m of messages" class="p-2 border-round surface-200">{{ m }}</div>
    </div>
    <div class="flex gap-2 mt-2">
      <input pInputText type="text" [(ngModel)]="input" placeholder="Type a message" class="w-full" (keydown.enter)="onSend()"/>
      <button pButton type="button" label="Send" icon="pi pi-send" (click)="onSend()" [disabled]="!connected || !input"></button>
    </div>
  </p-card>
`;


