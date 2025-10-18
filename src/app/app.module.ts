import { NgModule } from '@angular/core';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';

// PrimeNG modules
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { PasswordModule } from 'primeng/password';
import { ButtonModule } from 'primeng/button';
import { AvatarModule } from 'primeng/avatar';
import { ToolbarModule } from 'primeng/toolbar';
import { CardModule } from 'primeng/card';
import { MenubarModule } from 'primeng/menubar';

// Routing
import { AppRoutingModule } from './app-routing.module';

// Components
import { AppComponent } from './app.component';
import { LoginDialogComponent } from './auth/login-dialog.component';
import { RegisterDialogComponent } from './auth/register-dialog.component';

@NgModule({
  declarations: [AppComponent, LoginDialogComponent, RegisterDialogComponent],
  imports: [
    BrowserModule,
    BrowserAnimationsModule,
    FormsModule,
    ReactiveFormsModule,
    HttpClientModule,
    AppRoutingModule,
    DialogModule,
    InputTextModule,
    PasswordModule,
    ButtonModule,
    AvatarModule,
    ToolbarModule,
    CardModule,
    MenubarModule
  ],
  bootstrap: [AppComponent]
})
export class AppModule {}
