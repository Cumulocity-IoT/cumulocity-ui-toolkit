import {
  Component,
  DestroyRef,
  inject,
  Input,
  type OnInit,
  type TemplateRef,
  ViewChild,
  ChangeDetectionStrategy,
} from '@angular/core';
import { gettext } from '@c8y/ngx-components/gettext';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormGroup } from '@angular/forms';
import { CoreModule, OptionsService } from '@c8y/ngx-components';
import { type FormlyFieldConfig, FormlyModule } from '@ngx-formly/core';
import { cloneDeep } from 'lodash';
import { debounceTime, Subject } from 'rxjs';
import {
  KPI_AGGREGATOR_WIDGET__CHART_LEGEND_POSITION_OPTIONS,
  KPI_AGGREGATOR_WIDGET__DEFAULT_CONFIG,
  KPI_AGGREGATOR_WIDGET__DISPLAY_OPTIONS,
  KPI_AGGREGATOR_WIDGET__SORT_OPTIONS,
  KPI_AGGREGATOR_WIDGET_ORDER_OPTIONS,
} from '../../models/kpi-aggregator-widget.const';
import { type KpiAggregatorWidgetConfig } from '../../models/kpi-aggregator-widget.model';
import { KpiAggregatorWidgetComponent } from '../kpi-aggregator-widget/kpi-aggregator-widget.component';
import { WidgetConfigService } from '@c8y/ngx-components/context-dashboard';
import { setWidgetPreview } from '~helpers/widget-preview.helper';

@Component({
  selector: 'c8y-kpi-aggregator-widget-config',
  templateUrl: './kpi-aggregator-widget-config.component.html',
  styleUrl: './kpi-aggregator-widget-config.component.less',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CoreModule, FormlyModule, KpiAggregatorWidgetComponent],
})
export class KpiAggregatorWidgetConfigComponent implements OnInit {
  private readonly widgetConfigService = inject(WidgetConfigService);
  private readonly destroyRef = inject(DestroyRef);
  private optionsService = inject(OptionsService);
  private readonly previewUpdate$ = new Subject<void>();

  @ViewChild('widgetPreview')
  set previewMapSet(template: TemplateRef<unknown>) {
    setWidgetPreview(this.widgetConfigService, template);
  }

  @Input() set config(config: KpiAggregatorWidgetConfig) {
    this._config = config;
    this.syncFormStateFromConfig();
  }

  get config(): KpiAggregatorWidgetConfig {
    return this._config;
  }

  form = new FormGroup({});
  formModel: KpiAggregatorWidgetConfig = cloneDeep(KPI_AGGREGATOR_WIDGET__DEFAULT_CONFIG);
  previewConfig: KpiAggregatorWidgetConfig = cloneDeep(KPI_AGGREGATOR_WIDGET__DEFAULT_CONFIG);
  previewRenderKey = 0;

  fields: FormlyFieldConfig[] = [
    {
      // 1. request
      fieldGroup: [
        {
          key: 'query',
          type: 'input',
          props: {
            label: gettext('Query'),
            required: true,
            description: gettext(
              'Placeholders (<code>[foo]</code>) can be used to set query parameters based on the current dashboards context.<br>For example: <code>(kpi_Group.groupId eq [kpi_GroupId]).'
            ),
          },
        },
        {
          fieldGroupClassName: 'row',
          fieldGroup: [
            {
              key: 'pageSize',
              type: 'number',
              className: 'col-md-4',
              props: {
                label: gettext('Page Size'),
                required: true,
                min: 1,
                max: 2000,
                step: 250,
                description: gettext(
                  'The <b>number of items</b> you want to load per request.<br>The lower the number, the quicker the response.'
                ),
              },
            },
            {
              key: 'pageLimit',
              type: 'number',
              className: 'col-md-4',
              props: {
                label: gettext('Page Limit'),
                min: 0,
                step: 1,
                description: gettext(
                  'The <b>maximal number of pages</b> you want to load initially.<br>Set it to <code>0</code>, to use the maximal supported number of pages.'
                ),
              },
            },
            {
              key: 'parallelRequests',
              type: 'number',
              className: 'col-md-4',
              props: {
                label: gettext('Number of parallel requests'),
                min: 1,
                max: 10,
                step: 1,
                description: gettext(
                  'If you want to load pages in parallel, instead of one after another.<br>This can reduce the time for the overall process to finish, but might also stress the tenant.'
                ),
              },
            },
          ],
        },
      ],
    },
    {
      // 2. view
      fieldGroup: [
        {
          key: 'display',
          type: 'select',
          props: {
            label: gettext('Display Mode'),
            required: true,
            options: KPI_AGGREGATOR_WIDGET__DISPLAY_OPTIONS,
          },
        },
        {
          template: '<hr />',
        },
        {
          key: 'kpiFragment',
          type: 'input',
          props: {
            label: gettext('KPI Fragment'),
            required: true,
            description: gettext(
              'The inventory managed object fragment, that serves as the basis of the aggregation e.g. <code>c8y_ActiveAlarmsStatus.major</code>'
            ),
          },
          expressions: {
            hide: 'model.display == "list"',
          },
        },
        {
          key: 'groupBy',
          type: 'input',
          props: {
            label: gettext('Group by'),
            placeholder: gettext('c8y_Hardware.model'),
          },
          expressions: {
            hide: 'model.display == "list"',
          },
        },
        {
          key: 'label',
          type: 'input',
          props: {
            label: gettext('Label'),
            placeholder: gettext('type'),
            description: gettext(
              'The fragment of the inventory managed object that should be displayed in the output; e.g. <code>type</code>.'
            ),
          },
          expressions: {
            hide: 'model.display != "aggregate" && model.display != "pieAggregate"',
          },
        },
        {
          key: 'sort',
          type: 'select',
          props: {
            label: gettext('Sort'),
            options: KPI_AGGREGATOR_WIDGET__SORT_OPTIONS,
          },
          expressions: {
            hide: 'model.display == "pieCount" || model.display == "pieAggregate"',
          },
        },
        {
          key: 'order',
          type: 'select',
          props: {
            label: gettext('Order'),
            options: KPI_AGGREGATOR_WIDGET_ORDER_OPTIONS,
          },
          expressions: {
            hide: 'model.display == "pieCount" || model.display == "pieAggregate"',
          },
        },
      ],
    },
    {
      // 3. style
      expressions: {
        hide: 'model.display == "list"',
      },
      fieldGroup: [
        {
          key: 'chartLegendPosition',
          type: 'select',
          props: {
            label: gettext('Chart Legend Position'),
            options: KPI_AGGREGATOR_WIDGET__CHART_LEGEND_POSITION_OPTIONS,
          },
          expressions: {
            hide: 'model.display != "pieCount" && model.display != "pieAggregate"',
          },
        },
        {
          fieldGroupClassName: 'row',
          fieldGroup: [
            {
              key: 'color',
              type: 'input',
              className: 'col-md-9',
              props: {
                label: gettext('Background Color'),
                type: 'color',
                description: gettext(
                  'Color as Hex, e.g. <code>#FF0000</code>.<br>By default the primary brand theme color will be used.'
                ),
              },
              expressions: {
                hide: 'model.display == "pieCount" || model.display == "pieAggregate"',
              },
            },
            {
              key: 'opacity',
              type: 'number',
              className: 'col-md-3',
              props: {
                label: gettext('Background Opacity'),
                min: 0,
                max: 100,
                step: 10,
                addonRight: {
                  text: '%',
                },
                description: gettext(
                  'The opacity of the item background color in percent. <code>10</code>% means the item item chart background will be mostly tanslucent.'
                ),
              },
              expressions: {
                hide: 'model.display == "pieCount" || model.display == "pieAggregate"',
              },
            },
          ],
        },
      ],
    },
    {
      // 4. misc
      fieldGroup: [
        {
          template: '<hr />',
        },
        {
          key: 'percent',
          type: 'checkbox',
          props: {
            label: gettext('Show Percent'),
          },
          expressions: {
            hide: 'model.display == "list"',
          },
        },
        {
          key: 'showMeta',
          type: 'checkbox',
          props: {
            label: gettext('Show Meta Info'),
            description: gettext('Displays query duration and paging information.'),
          },
        },
        {
          key: 'runOnLoad',
          type: 'checkbox',
          props: {
            label: gettext('Run on Load'),
            description: gettext(
              'If active, starts to query on page load. Otherwise triggered manually.'
            ),
          },
        },
      ],
    },
  ];

  private defaultConfig = cloneDeep(KPI_AGGREGATOR_WIDGET__DEFAULT_CONFIG);
  private _config!: KpiAggregatorWidgetConfig;

  ngOnInit(): void {
    this.previewUpdate$
      .pipe(debounceTime(1000), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        if (!this._config) {
          return;
        }

        this.previewConfig = cloneDeep(this._config);
        this.previewRenderKey += 1;
      });

    this.setTenantConfigs();
    this.syncFormStateFromConfig();
  }

  onModelChange(model: KpiAggregatorWidgetConfig): void {
    if (!this._config) {
      return;
    }

    this.formModel = this._config;

    if (model !== this._config) {
      Object.assign(this._config, model);
    }

    this.schedulePreviewRefresh();
  }

  private setTenantConfigs() {
    // override default with branding
    const branding = this.optionsService.brandingCssVars;

    if (branding && Object.hasOwn(branding, 'brand-primary')) {
      this.defaultConfig.color = branding['brand-primary'];
    }
  }

  private syncFormStateFromConfig(): void {
    if (!this._config) {
      return;
    }

    // Keep defaults and current input in sync while preserving the input object reference.
    const mergedConfig: KpiAggregatorWidgetConfig = {
      ...this.defaultConfig,
      ...this._config,
    };

    Object.assign(this._config, mergedConfig);
    this.formModel = this._config;
    this.schedulePreviewRefresh();
  }

  private schedulePreviewRefresh(): void {
    this.previewUpdate$.next();
  }
}
