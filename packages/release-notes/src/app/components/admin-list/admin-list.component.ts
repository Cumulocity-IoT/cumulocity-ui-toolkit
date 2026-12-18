import { Component, DestroyRef, inject, type OnInit, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AlertService, CoreModule } from '@c8y/ngx-components';
import { BsModalService } from 'ngx-bootstrap/modal';
import { take } from 'rxjs/operators';
import { type ReleaseNote } from '../../models/release-notes.model';
import { ReleaseNotesService } from '../../services/release-notes.service';
import { ReminderNotesAdminModalComponent } from '../admin-modal/admin-modal.component';
import { TranslateService } from '@ngx-translate/core';

@Component({
  selector: 'c8y-release-notes-admin-list',
  templateUrl: './admin-list.component.html',
  styleUrl: './admin-list.component.scss',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CoreModule],
})
export class ReminderNotesAdminListComponent implements OnInit {
  private releaseNotesService = inject(ReleaseNotesService);
  private alertService = inject(AlertService);
  private modalService = inject(BsModalService);
  private translateService = inject(TranslateService);
  private destroyRef = inject(DestroyRef);

  releaseNotes: ReleaseNote[] = [];
  isLoading = false;

  ngOnInit(): void {
    void this.reload();
  }

  add(): void {
    const ref = this.modalService.show(ReminderNotesAdminModalComponent, {
      class: 'modal-md',
    });

    ref.onHidden?.pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      void this.reload();
    });
  }

  async delete(release: ReleaseNote): Promise<void> {
    try {
      await this.releaseNotesService.delete(release.id);
      this.releaseNotes = this.releaseNotes.filter((r) => r.id !== release.id);
      this.alertService.success(
        this.translateService.instant('Release {{version}} deleted', {
          version: release.version,
        }) as string
      );
    } catch (error) {
      this.alertService.danger(
        this.translateService.instant('Could not delete release note') as string,
        error as string
      );
    }
  }

  edit(release: ReleaseNote): void {
    const ref = this.modalService.show(ReminderNotesAdminModalComponent, {
      class: 'modal-md',
      initialState: { release },
    });

    ref.onHidden?.pipe(take(1), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      void this.reload();
    });
  }

  async reload(): Promise<void> {
    this.isLoading = true;
    this.releaseNotes = [];

    try {
      this.releaseNotes = await this.releaseNotesService.list(false, false, 2000);
    } catch (error) {
      // An empty list plus a spinner that never stops reads as "no release notes".
      this.alertService.danger(
        this.translateService.instant('Could not load the release notes') as string,
        error as string
      );
    } finally {
      this.isLoading = false;
    }
  }

  async publish(release: ReleaseNote, isPublished: boolean): Promise<void> {
    try {
      await this.releaseNotesService.publish(release, isPublished);
      this.alertService.success(
        isPublished
          ? (this.translateService.instant('Release note {{version}} published', {
              version: release.version,
            }) as string)
          : (this.translateService.instant('Release note {{version}} unpublished', {
              version: release.version,
            }) as string)
      );
    } catch (error) {
      // The user has to know the publish state did not change.
      this.alertService.danger(
        this.translateService.instant('Could not update release note') as string,
        error as string
      );
    }
  }
}
