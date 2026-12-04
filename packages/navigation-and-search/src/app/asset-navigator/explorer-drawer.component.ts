import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  type ElementRef,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { type BottomDrawerRef, BottomDrawerService, CoreModule } from '@c8y/ngx-components';
import { AssetTreeComponent } from '../core/components/asset-tree/asset-tree.component';
import {
  DRAWER_TREE_CONFIG,
  type AssetActivation,
} from '../core/components/asset-tree/asset-tree.model';
import { AssetTreeService } from '../core/components/asset-tree/asset-tree.service';
import { AssetStoreService } from '../core/services/asset-store/asset-store.service';
import { AssetNavigationService } from './asset-navigation.service';
import {
  NavigatorSettingsDrawerComponent,
  type SettingsTab,
} from './navigator-settings-drawer.component';
import { treeFilterActive } from '../core/services/settings/tree-filter.model';
import { NavigatorSettingsService } from '../core/services/settings/navigator-settings.service';
import {
  DRAWER_MAX_WIDTH,
  DRAWER_MIN_WIDTH,
  ExplorerDrawerService,
} from './explorer-drawer.service';

/** The stylesheet's `left` of `.ps-drawer`, used while the navigator is not measured. */
const DRAWER_FALLBACK_LEFT = 240;

/**
 * The drawer's `left` for a measured navigator edge, clamped in CSS against the containing
 * block's current width (the viewport: the drawer is `position: fixed`): never left of the
 * viewport, and never so far right that less than {@link DRAWER_MIN_WIDTH} remains. Resolved by
 * the browser at layout time, so it holds even while the measured edge is out of date — e.g. a
 * navigator that is still sliding off-canvas after a resize. On a wide viewport it is the
 * measured edge.
 */
export function drawerLeft(anchorLeft: number): string {
  return `max(0px, min(${anchorLeft}px, 100% - ${DRAWER_MIN_WIDTH}px))`;
}

/** The drawer's `max-width`: what remains of the viewport right of `left` (a CSS length). */
export function drawerWidthLimit(left: string): string {
  return `calc(100% - ${left})`;
}

/**
 * Container B — the explorer drawer (§5).
 *
 * Replaces the side-menu asset-tree entry: same place and gesture users already know,
 * but wide enough that a turbine name and model fit without ellipsis (P1, AC-T2), with
 * a sticky path header so the path you came from cannot scroll away (P5).
 *
 * It hosts the one `AssetTreeComponent` with the drawer's config, and it deliberately
 * does **not** clip horizontally — the cascade grows out of its right edge (§6.4).
 */
@Component({
  selector: 'ps-explorer-drawer',
  templateUrl: './explorer-drawer.component.html',
  styleUrls: ['./explorer-drawer.component.less'],
  imports: [CoreModule, AssetTreeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExplorerDrawerComponent {
  protected readonly drawer = inject(ExplorerDrawerService);
  private readonly settingsService = inject(NavigatorSettingsService);
  protected readonly settings = this.settingsService.settings;
  protected readonly tree = inject(AssetTreeService);
  protected readonly filterActive = computed(() => treeFilterActive(this.settings().treeFilter));
  private readonly assets = inject(AssetStoreService);
  private readonly navigation = inject(AssetNavigationService);
  private readonly bottomDrawers = inject(BottomDrawerService);

  // Not `required`: the tree's `cascadeHost` binding is evaluated in the same change
  // detection pass that creates `#panel`, so the query is still empty at that point.
  // Harmless — the drawer passes an explicit `cascadeFromLeft`, and the host is only the
  // fallback for deriving it.
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly filterInput = viewChild<ElementRef<HTMLInputElement>>('filterInput');
  private readonly settingsButton = viewChild<ElementRef<HTMLButtonElement>>('settingsButton');

  protected readonly treeConfig = DRAWER_TREE_CONFIG;
  protected readonly minWidth = DRAWER_MIN_WIDTH;
  protected readonly maxWidth = DRAWER_MAX_WIDTH;

  /**
   * Read straight from the shared tree state — the input renders the one term the tree is
   * actually filtered by, so the drawer can never show an empty field over a filtered
   * tree (see `AssetTreeService.searchText`).
   */
  protected readonly searchText = this.tree.searchText;

  /**
   * The selected node's path, sticky above the tree (§5.2, P5). Never truncated below
   * the last two segments — middle segments collapse to `…`, with the full path on the
   * element's title.
   */
  protected readonly pathSegments = computed(() => {
    const selectedId = this.tree.selectedId();

    if (!selectedId) return [];

    return this.assets.pathOf(selectedId).map((node) => node.name);
  });

  protected readonly pathLabel = computed(() => this.pathSegments().join(' › '));

  /**
   * Reflow (WCAG 1.4.10): on a narrow viewport the navigator is off-canvas and its measured
   * right edge is negative, and the stored width can exceed the viewport. The drawer starts
   * inside the viewport and is never wider than what is left of it (see {@link drawerLeft}).
   * `null` (not measured): the stylesheet's `left` applies.
   */
  protected readonly left = computed(() => {
    const anchor = this.drawer.anchor();

    return anchor ? drawerLeft(anchor.left) : null;
  });

  protected readonly widthLimit = computed(() =>
    drawerWidthLimit(this.left() ?? `${DRAWER_FALLBACK_LEFT}px`)
  );

  /** The open settings drawer, so the cog cannot stack a second one. */
  private settingsDrawer: BottomDrawerRef<NavigatorSettingsDrawerComponent> | null = null;
  protected readonly settingsOpen = signal(false);

  /** Teardown for an in-progress width drag, or `null` when none is running. */
  private endDrag: (() => void) | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.endDrag?.();
      void this.settingsDrawer?.close();
    });

    // Hiding the search (settings drawer) must not leave an invisible filter applied.
    effect(() => {
      if (!this.settings().showSearch && untracked(this.searchText))
        this.tree.setFilter({ searchText: '' });
    });

    // Chrome budget above the hierarchy, from the measured navigator header (see
    // `ExplorerDrawerService.chromeHeight`) — written imperatively rather than through a
    // `[style.--…]` binding so the CSS fallback stays in the stylesheet when nothing was
    // measured. The breadcrumb absorbs the remainder; see the stylesheet.
    effect(() => {
      const panel = this.panel()?.nativeElement;
      const chrome = this.drawer.chromeHeight();

      if (!panel) return;
      if (chrome) panel.style.setProperty('--ps-drawer-chrome-height', `${chrome}px`);
      else panel.style.removeProperty('--ps-drawer-chrome-height');
    });
  }

  protected onSearch(value: string): void {
    this.tree.setFilter({ searchText: value });
  }

  /** Trailing button: reset when there is a term, focus when there is not. */
  protected onResetSearch(): void {
    this.tree.setFilter({ searchText: '' });
    this.filterInput()?.nativeElement.focus();
  }

  /** Type-ahead in the tree lands in the filter input (§3.6) — only while it is shown. */
  protected onFilterTyped(character: string): void {
    if (!this.settings().showSearch) return;
    this.tree.setFilter({ searchText: this.searchText() + character });
    const input = this.filterInput()?.nativeElement;

    if (input) {
      input.focus();
      // After the signal write has been rendered, so the caret ends up after the
      // character the user just typed rather than before it.
      requestAnimationFrame(() => input.setSelectionRange(input.value.length, input.value.length));
    }
  }

  protected async onActivate(event: AssetActivation): Promise<void> {
    // The drawer stays open, pinned or not: routing is now what a plain click does, so
    // closing here would tear the drawer down on the first step of any traversal. Closing
    // is the user's own act — Esc, the backdrop, or the close button.
    await this.navigation.open(event.node, event.newTab, event.view);
  }

  /**
   * The settings, in a bottom drawer over the page (cog in the header). It stays open while
   * the user navigates the tree — a setting is easiest to judge on the tree it changes.
   */
  protected onOpenSettings(tab: SettingsTab): void {
    if (this.settingsDrawer) return;
    const ref = this.bottomDrawers.openDrawer(NavigatorSettingsDrawerComponent, {
      closeOnNavigation: false,
      initialState: { initialTab: tab },
    });

    this.settingsDrawer = ref;
    this.settingsOpen.set(true);
    ref.onClosed$.subscribe(() => {
      this.settingsDrawer = null;
      this.settingsOpen.set(false);
      // The focus was in the closed drawer (Esc, its Done button): back to the cog. A click
      // outside that put the focus elsewhere keeps it there.
      const active = document.activeElement;

      if (!active || active === document.body || active.closest('c8y-bottom-drawer'))
        this.settingsButton()?.nativeElement.focus();
    });
  }

  /** The filter bar's ✕: the conditions stay, the tree shows everything. */
  protected onFilterOff(): void {
    void this.settingsService.update({
      treeFilter: { ...this.settings().treeFilter, enabled: false },
    });
  }

  protected onRequestClose(): void {
    this.drawer.close();
  }

  // ── resize (§5.1) ────────────────────────────────────────────────────────────

  protected onResizeStart(event: PointerEvent): void {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = this.drawer.width();

    // Closing the cascade on resize start is a rule, not a nicety: an open panel's left
    // edge is pinned to a width that is about to change (§6.4 rule 5).
    this.drawer.beginResize();

    const move = (moveEvent: PointerEvent) => {
      this.drawer.setWidth(startWidth + (moveEvent.clientX - startX));
    };
    // `pointercancel` too, and a teardown registered on the component: a drag interrupted
    // by the browser (or by the drawer closing mid-drag) would otherwise leave a
    // `pointermove` handler on `window` resizing a drawer that is no longer there.
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      this.endDrag = null;
      void this.drawer.endResize();
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    this.endDrag = up;
  }

  protected onResizeKeydown(event: KeyboardEvent): void {
    // The grip is reachable and usable without a pointer (NFR-T3).
    const step = event.shiftKey ? 40 : 10;

    if (event.key === 'ArrowLeft') this.drawer.setWidth(this.drawer.width() - step);
    else if (event.key === 'ArrowRight') this.drawer.setWidth(this.drawer.width() + step);
    else return;
    event.preventDefault();
    void this.drawer.endResize();
  }

  protected async onTogglePin(): Promise<void> {
    await this.drawer.togglePinned();
  }

  /** Outside click closes the drawer only while it is overlaying content (§5.1). */
  protected onBackdropClick(): void {
    if (!this.drawer.pinned()) this.drawer.close();
  }

  protected get panelElement(): ElementRef<HTMLElement> | undefined {
    return this.panel();
  }
}
