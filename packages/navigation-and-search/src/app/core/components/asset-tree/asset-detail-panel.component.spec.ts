import { signal } from '@angular/core';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { AiContextService } from '../../services/ai-context.service';
import { AssetDefinitionService } from '../../services/asset-store/asset-definition.service';
import { AssetIconService } from '../../services/asset-store/asset-icon.service';
import { AssetStoreService } from '../../services/asset-store/asset-store.service';
import { NavigatorSettingsService } from '../../services/settings/navigator-settings.service';
import { AssetDetailPanelComponent } from './asset-detail-panel.component';
import { AssetDetailService, type AssetLatestValues } from './asset-detail.service';
import { AssetTreeService } from './asset-tree.service';
import { RollupService } from './rollup.service';

/** The panel's protected state, read by the spec. */
interface PanelInternals {
  loading(): boolean;
  failed(): boolean;
  latest(): AssetLatestValues | null;
}

describe('AssetDetailPanelComponent', () => {
  /** One read per `loadLatest` call; cancelling it resolves it with `null`, as the service does. */
  let reads: { assetId: string; resolve: (values: AssetLatestValues | null) => void }[];

  beforeEach(() => {
    reads = [];

    const loadLatest = (assetId: string) => {
      let resolve!: (values: AssetLatestValues | null) => void;
      const result = new Promise<AssetLatestValues | null>((done) => (resolve = done));

      reads.push({ assetId, resolve });

      return { result, cancel: (): void => undefined };
    };

    TestBed.configureTestingModule({
      imports: [AssetDetailPanelComponent],
      providers: [
        {
          provide: AssetStoreService,
          useValue: {
            node: (): undefined => undefined,
            rollupOf: (): object => ({}),
            pathLabel: (): string => '',
            hierarchy: (): null => null,
          },
        },
        {
          provide: AssetDetailService,
          useValue: { cachedLatest: (): undefined => undefined, loadLatest },
        },
        { provide: AssetTreeService, useValue: { isPinned: (): boolean => false } },
        {
          provide: NavigatorSettingsService,
          useValue: { settings: signal({ detailPanel: { types: {}, default: [] } }) },
        },
        { provide: AssetDefinitionService, useValue: { available: signal([]) } },
        { provide: RollupService, useValue: { rows: (): unknown[] => [] } },
        { provide: AssetIconService, useValue: { iconFor: (): string => '' } },
        {
          provide: AiContextService,
          useValue: {
            report: (): void => undefined,
            remove: (): void => undefined,
            onRefresh: (): void => undefined,
          },
        },
      ],
    }).overrideComponent(AssetDetailPanelComponent, { set: { imports: [], template: '' } });
  });

  it('ignores the cancelled read of the row the pointer left', fakeAsync(() => {
    const fixture = TestBed.createComponent(AssetDetailPanelComponent);
    const panel = fixture.componentInstance as unknown as PanelInternals;

    fixture.componentRef.setInput('assetId', 'A');
    fixture.detectChanges();
    fixture.componentRef.setInput('assetId', 'B');
    fixture.detectChanges();
    expect(reads.map((read) => read.assetId)).toEqual(['A', 'B']);

    // A's read settles late with `null` (what a cancelled handle resolves to)
    reads[0].resolve(null);
    flushMicrotasks();
    expect(panel.failed()).toBeFalse();
    expect(panel.loading()).toBeTrue();

    const values: AssetLatestValues = { values: { 'c8y_Temperature.T': { value: 21 } } };

    reads[1].resolve(values);
    flushMicrotasks();
    expect(panel.loading()).toBeFalse();
    expect(panel.failed()).toBeFalse();
    expect(panel.latest()).toEqual(values);
  }));
});
