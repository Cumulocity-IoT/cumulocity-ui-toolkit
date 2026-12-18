import { Component, inject, type OnInit, ChangeDetectionStrategy } from '@angular/core';
import { CoreModule } from '@c8y/ngx-components';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { type ReleaseNote } from '../../models/release-notes.model';
import { ReleaseNotesService } from '../../services/release-notes.service';

@Component({
  selector: 'c8y-release-notes-display-list-modal',
  templateUrl: './display-list-modal.component.html',
  styleUrl: './display-list-modal.component.scss',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CoreModule],
})
export class ReleaseNotesDisplayListModalComponent implements OnInit {
  private bsModalRef = inject(BsModalRef);
  private releaseNoteService = inject(ReleaseNotesService);

  releaseNotes: ReleaseNote[] = [];
  showOnlyNewReleases = false;

  ngOnInit(): void {
    void this.loadReleaseNotes();
  }

  close(): void {
    this.bsModalRef.hide();
  }

  private async loadReleaseNotes(): Promise<void> {
    this.releaseNotes = await this.releaseNoteService.list(this.showOnlyNewReleases);
    this.releaseNoteService.setLastChecked();
  }
}
