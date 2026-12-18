import { Routes } from '@angular/router';
import { AdminDashboardComponent } from './admin-dashboard/admin-dashboard.component';
import { adminGuard } from './core/admin.guard';

export const routes: Routes = [
  { path: 'admin', component: AdminDashboardComponent, canActivate: [adminGuard] }
];
