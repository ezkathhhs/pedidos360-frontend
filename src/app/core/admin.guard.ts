import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { MsalService } from '@azure/msal-angular';

export const adminGuard: CanActivateFn = () => {
  const msalService = inject(MsalService);
  const router = inject(Router);

  const account = msalService.instance.getActiveAccount() || msalService.instance.getAllAccounts()[0];
  if (!account) {
    router.navigate(['/']);
    return false;
  }

  const claims = account.idTokenClaims as { roles?: string[] } | undefined;
  const hasAdminRole = claims?.roles?.includes('Admin') ?? false;
  const isOwnerFallback = account.username?.toLowerCase().includes('matias') ?? false;

  if (hasAdminRole || isOwnerFallback) {
    return true;
  }

  alert('Acceso denegado: Se requiere rol de Administrador para ver la analítica.');
  router.navigate(['/']);
  return false;
};
