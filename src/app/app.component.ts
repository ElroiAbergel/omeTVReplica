import { Component } from '@angular/core';
import { AuthService } from './auth/auth.service';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'omeTVReplica';
  loginVisible = false;
  registerVisible = false;

  constructor(public auth: AuthService) {}

  openLogin()      { this.loginVisible = true; }
  openRegister()   { this.registerVisible = true; }

  async onLogin(payload: { email: string; password: string }) {
    try {
      await firstValueFrom(this.auth.login(payload.email, payload.password));
      this.loginVisible = false;
    } catch (e) {
      console.error('Login failed', e);
    }
  }

  async onRegister(payload: { name: string; email: string; password: string }) {
    try {
      await firstValueFrom(this.auth.register(payload.name, payload.email, payload.password));
      // אחרי הרשמה מוצלחת – נסגור ויהיה כבר user$ מעודכן
      this.registerVisible = false;
    } catch (e) {
      console.error('Register failed', e);
    }
  }
}
