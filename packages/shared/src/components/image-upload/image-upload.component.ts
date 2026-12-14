import { inject, output, Component, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { type IManagedObjectBinary, InventoryBinaryService } from '@c8y/client';
import {
  AlertService,
  CoreModule,
  type DropAreaComponent,
  type DroppedFile,
} from '@c8y/ngx-components';
import { isNil } from 'lodash';

@Component({
  selector: 'image-upload',
  templateUrl: './image-upload.component.html',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [CoreModule, FormsModule],
})
export class ImageUploadComponent {
  selectedFile?: File;
  isLoading = false;
  @ViewChild('fileUpload') fileUpload!: DropAreaComponent;
  FILE_SIZE_LIMIT = 1024 * 1024 * 100;

  readonly imageUploaded = output<IManagedObjectBinary>();

  private binaryService = inject(InventoryBinaryService);

  private alert = inject(AlertService);

  onFileDropped(droppedFiles?: DroppedFile[]) {
    if (isNil(droppedFiles)) {
      this.selectedFile = undefined;

      return;
    }

    if (droppedFiles.length > 1) {
      this.alert.danger('Upload of multiple files is not allowed');
      this.resetFileUpload();

      return;
    }
    const [file] = droppedFiles;

    if (file.file.size > this.FILE_SIZE_LIMIT) {
      this.alert.danger(
        `Maximum file size of ${this.FILE_SIZE_LIMIT / (1024 * 1024)} MB exceeded!`
      );
      this.resetFileUpload();

      return;
    }
    this.selectedFile = file.file;

    this.isLoading = true;
    void this.binaryService
      .create(file.file)
      .then((result) => {
        this.imageUploaded.emit(result.data);
      })
      .finally(() => {
        this.isLoading = false;
      });
  }

  private resetFileUpload() {
    this.selectedFile = undefined;
    // What the drop area's own `onDelete()` does, without re-emitting `dropped(null)` into
    // `onFileDropped`: `files` is typed non-optional, so it is removed reflectively.
    Reflect.deleteProperty(this.fileUpload, 'files');
    this.fileUpload.filesNameString = '';
    this.fileUpload.errorMessage = '';
    this.fileUpload.errors = false;
  }
}
