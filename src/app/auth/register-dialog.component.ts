import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';

@Component({
  selector: 'app-register-dialog',
  templateUrl: './register-dialog.component.html',
  styleUrls: ['./register-dialog.component.css']
})
export class RegisterDialogComponent {
  @Input() visible = false;
  @Output() visibleChange = new EventEmitter<boolean>();
  @Output() submit = new EventEmitter<{ name: string; email: string; password: string }>();

  constructor(private fb: FormBuilder) {}

  form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(4)]],
    confirm: ['', [Validators.required]],
  });

  get mismatch() {
    const { password, confirm } = this.form.value as any;
    return password && confirm && password !== confirm;
  }

  close() { this.visible = false; this.visibleChange.emit(false); }

  onSubmit() {
    if (this.form.invalid || this.mismatch) { this.form.markAllAsTouched(); return; }
    const { name, email, password } = this.form.value as { name: string; email: string; password: string };
    this.submit.emit({ name, email, password });
  }
}
