import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, tap } from 'rxjs';

export interface AuthUser { _id: string; email: string; name: string; }

@Injectable({ providedIn: 'root' })
export class AuthService {
  // אם קונפיג של proxy קיים, שנה ל- '/api'
  private base = 'http://localhost:8080/api';
  readonly user$ = new BehaviorSubject<AuthUser | null>(this.loadFromStorage());

  constructor(private http: HttpClient) {}

  register(name: string, email: string, password: string) {
    return this.http.post<AuthUser>(`${this.base}/auth/register`, { name, email, password })
      .pipe(tap(u => this.setUser(u)));
  }

  login(email: string, password: string) {
    return this.http.post<{ ok: boolean; user: AuthUser }>(`${this.base}/auth/login`, { email, password })
      .pipe(tap(res => this.setUser(res.user)));
  }

  logout() { this.user$.next(null); localStorage.removeItem('auth_user'); }

  private setUser(u: AuthUser) {
    this.user$.next(u);
    localStorage.setItem('auth_user', JSON.stringify(u));
  }
  private loadFromStorage(): AuthUser | null {
    try { const raw = localStorage.getItem('auth_user'); return raw ? JSON.parse(raw) as AuthUser : null; }
    catch { return null; }
  }
}
