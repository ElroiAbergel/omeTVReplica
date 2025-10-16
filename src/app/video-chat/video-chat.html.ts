export const template = `
  <div class="p-3">
    <p-card header="Ome-like Chat" subheader="Random video chat MVP">
      <div class="grid">
        <div class="col-12 md:col-6">
          <video #local class="w-full border-round" autoplay playsinline muted></video>
        </div>
        <div class="col-12 md:col-6">
          <video #remote class="w-full border-round" autoplay playsinline [muted]="remoteMuted"></video>
        </div>
      </div>
      <div class="flex gap-2 align-items-center mt-3">
        <button pButton type="button" label="Start" icon="pi pi-play" (click)="start()" [disabled]="connected"></button>
        <button pButton type="button" label="Next" icon="pi pi-refresh" (click)="next()" [disabled]="!connected"></button>
        <button pButton type="button" label="End" icon="pi pi-stop" (click)="end()" [disabled]="!connected" class="p-button-danger"></button>
        <button pButton type="button" label="Report" icon="pi pi-flag" (click)="report()" [disabled]="!connected" class="p-button-warning"></button>
        <p-toggleButton onLabel="Remote Muted" offLabel="Remote Unmuted" [(ngModel)]="remoteMuted"></p-toggleButton>
        <span class="ml-auto opacity-80">{{ status }}</span>
      </div>
      <div class="mt-3">
        <app-text-chat [messages]="chatLog" [connected]="connected" (send)="sendChatFromChild($event)"></app-text-chat>
      </div>
    </p-card>
  </div>
`;


