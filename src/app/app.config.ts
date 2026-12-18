 import { ApplicationConfig, importProvidersFrom } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptorsFromDi, HTTP_INTERCEPTORS } from '@angular/common/http';
import { routes } from './app.routes';
import { MsalModule, MsalService, MSAL_INSTANCE, MsalInterceptor, MsalBroadcastService, MSAL_INTERCEPTOR_CONFIG, MsalInterceptorConfiguration } from '@azure/msal-angular';
import { IPublicClientApplication, PublicClientApplication, InteractionType } from '@azure/msal-browser';

export function MSALInstanceFactory(): IPublicClientApplication {
  return new PublicClientApplication({
    auth: {
      clientId: 'd03e38f8-e3b1-4bc5-8272-2be0b2393100',
      authority: 'https://login.microsoftonline.com/e5372bf0-c5e3-4286-887c-79069f209c1f',
      // window.location.origin detectará automáticamente si estás en localhost o en la IP pública
      redirectUri: typeof window !== 'undefined' ? window.location.origin : '/'
    },
    cache: {
      cacheLocation: 'sessionStorage'
    }
  });
}

export function MSALInterceptorConfigFactory(): MsalInterceptorConfiguration {
  const protectedResourceMap = new Map<string, Array<string>>();
  // Tu API Gateway exacto que redirige a la EC2 del backend
  protectedResourceMap.set('https://8yrm3911wk.execute-api.us-east-1.amazonaws.com/*', ['api://d03e38f8-e3b1-4bc5-8272-2be0b2393100/Acceso.Total']);

  return {
    interactionType: InteractionType.Redirect,
    protectedResourceMap
  };
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideRouter(routes),
    provideHttpClient(withInterceptorsFromDi()),
    importProvidersFrom(MsalModule),
    { provide: MSAL_INSTANCE, useFactory: MSALInstanceFactory },
    { provide: HTTP_INTERCEPTORS, useClass: MsalInterceptor, multi: true },
    { provide: MSAL_INTERCEPTOR_CONFIG, useFactory: MSALInterceptorConfigFactory },
    MsalService,
    MsalBroadcastService
  ]
};