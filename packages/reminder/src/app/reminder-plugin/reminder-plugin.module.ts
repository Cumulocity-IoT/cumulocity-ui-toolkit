import { ENVIRONMENT_INITIALIZER, inject, importProvidersFrom } from '@angular/core';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { AlertModule, CoreModule, EventRealtimeService, hookAction } from '@c8y/ngx-components';
import { AssetSelectorModule } from '@c8y/ngx-components/assets-navigator';
import { FormlyModule } from '@ngx-formly/core';
import { CollapseModule } from 'ngx-bootstrap/collapse';
import { TooltipModule } from 'ngx-bootstrap/tooltip';
import { MomentModule } from 'ngx-moment';
import { AssetFieldType } from '~components/_formly-fields/asset-formly/asset-formly.component';
import { TimeFieldType } from '~components/_formly-fields/time-formly/time-formly.component';
import { ActiveTabService } from '~services/active-tab.service';
import { AssetAccessService } from '~services/asset-access.service';
import { provideModalServices } from '~helpers/modal-providers';
import { DomService } from '~services/dom.service';
import { LocalStorageService } from '~services/local-storage.service';
import { ReminderIndicatorComponent } from './components/reminder-indicator/reminder-indicator.component';
import { ReminderService } from './services/reminder.service';

export const ReminderPluginProviders = [
  // dependencies: api services
  provideHttpClient(withXhr()),
  EventRealtimeService,
  // dependencies: toolkit services
  AssetAccessService,
  ActiveTabService,
  DomService,
  LocalStorageService,
  ReminderService,
  ...provideModalServices(),
  importProvidersFrom(
    AssetSelectorModule,
    AlertModule,
    CollapseModule,
    CoreModule,
    FormlyModule.forChild({
      types: [
        { name: 'time', component: TimeFieldType },
        { name: 'asset', component: AssetFieldType },
      ],
    }),
    MomentModule,
    TooltipModule
  ),
  hookAction({
    component: ReminderIndicatorComponent,
  }),
  {
    provide: ENVIRONMENT_INITIALIZER,
    multi: true,
    useValue: () => {
      void inject(ReminderService).init();
    },
  },
];

/** @deprecated Use ReminderPluginProviders instead */
export const ReminderPluginModule = ReminderPluginProviders;
