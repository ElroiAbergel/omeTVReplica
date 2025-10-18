import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';

@Component({
  selector: 'app-login-dialog',
  templateUrl: './login-dialog.component.html',
  styleUrls: ['./login-dialog.component.css']
})
export class LoginDialogComponent {
  @Input() visible = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() submit = new EventEmitter<{ email: string; password: string }>();
  @Output() openRegister = new EventEmitter<void>();  // חדש

  constructor(private fb: FormBuilder) {}

  form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(4)]],
  });

  close() { this.visible = false; this.visibleChange.emit(false); }

  onSubmit() {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const { email, password } = this.form.value as { email: string; password: string };
    this.submit.emit({ email, password });
  }

  onOpenRegister() {
    this.close();
    this.openRegister.emit();
  }
}
