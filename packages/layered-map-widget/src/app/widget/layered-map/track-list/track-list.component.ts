import { input, output, Component, ChangeDetectionStrategy } from '@angular/core';
import { CoreModule } from '@c8y/ngx-components';
import { type ITrack } from '../layered-map-widget.model';

@Component({
  selector: 'track-list',
  templateUrl: './track-list.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CoreModule],
})
export class TrackListComponent {
  title = input('');
  tracks = input<ITrack[]>([]);
  selectedTrackName = input('');
  selectable = input(false);

  readonly deleteTrack = output<ITrack>();
  readonly userChangedSelection = output<{
    checked: boolean;
    track: ITrack;
  }>();

  onUserChangedSelection(event: Event, track: ITrack): void {
    const checked = (<HTMLInputElement>event.currentTarget).checked;

    this.userChangedSelection.emit({
      checked,
      track: track,
    });
  }

  onDeleteTrack(track: ITrack): void {
    this.deleteTrack.emit(track);
  }
}
