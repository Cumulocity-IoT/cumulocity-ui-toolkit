# Components

## Alarm Icon

TODO: Add image here

## Pending Action

A button that runs an async action and shows it (Codex: feedback patterns, button pending state). While the action's
promise is pending, the button is disabled and carries `btn-pending` and `aria-busy="true"`, so a double click sends
once. It is active again when the promise settles; a rejection goes to Angular's `ErrorHandler`, so catch it in the
action to show an alert. The button's own `[disabled]` (an invalid form) still applies.

```HTML
<button
  class="btn btn-primary"
  [psPendingAction]="save"
  [disabled]="form.invalid"
  #saving="psPendingAction"
>
  {{ saving.pending() ? 'Saving…' : 'Save' }}
</button>
```

```typescript
imports: [PendingActionDirective], // from '~components/pending-action/pending-action.directive'

// a function, not a call: an arrow function field keeps `this`
readonly save = async (): Promise<void> => {
  await this.inventory.update(this.model);
  this.modalRef.hide(); // close a modal after the request, not before it
};
```

Do not name the field like a template reference variable of the same template (`#confirm` and `confirm`): the
template reference wins.

## Auto Refresh

<img src="auto-refresh/example.png" width="630" />

```HTML
<-- HTML -->
<div class="card-header separator-top separator-bottom sticky-top">
  <div class="fit-w d-flex a-i-center fit-h-20 m-l-auto">
    <ps-auto-refresh
      [isLoading$]="isLoading$"
      [isIntervalToggleEnabled]="true"
      (countdownEnded)="refresh()">
    </ps-auto-refresh>
  </div>
</div>
```

```typescript
// Module
@NgModule({
  imports: [PSAutoRefreshComponent]
})
export class MyModule {}

// Component
isLoading$ = new BehaviorSubject<boolean>(false);

refresh() {
  this.isLoading$.next(true);
  this.loadMyData().finally(() => {
    this.isLoading$.next(false);
  });
}
```

## Device Selector Modal

<img src="device-selector-modal/example.png" width="800" />

Within your module add the standalone component to the imports:

```typescript
import { ModalModule } from 'ngx-bootstrap/modal';
import { DeviceSelectorModalComponent } from './device-selector-modal.component';

@NgModule({
  declarations: [...],
  providers: [...],
  imports: [
    ModalModule,
    DeviceSelectorModalComponent,
  ]
});
```

In your components code, open it like this:

```typescript
constructor(public inventory: InventoryService, private modalService: BsModalService) {}

openAssignDevicesModal() {
    const modal = this.modalService.show(DeviceSelectorModalComponent, { class: 'modal-lg' });
    modal.content?.closeSubject.subscribe((res) => {
      if (res) {
        this.inventory
          .list({
            pageSize: 2000,
            ids: res.map(iid => iid.id!).join(','),
          })
          .then((res) => {
            // do whatever you want to do with res.data
          });
      }
    });
  }
```

## Heatmap (intensity based)

A heatmap which can be used to display heat based on the value given for every coordinate. The threshold will always be between 0 (green) and 100 (red). The heatmap will then divide every map-tile into 4x4 squares and calculate the average value over the values placed in this area. 

Within your module add the standalone component to the imports:

```typescript
@NgModule({
  declarations: [...],
  providers: [...],
  imports: [
    HeatmapComponent
  ]
});
```

You need to have leaflet and lodash installed in order to use this plugin.

```HTML
<ps-heatmap [options]="{ zoom: 13, maxZoom: 22 }" [data]="data" blurRadius=18></ps-heatmap>
```

## Image Upload

<img src="image-upload/example.png" width="400" />

Within your module add the standalone component to the imports:

```typescript
@NgModule({
  declarations: [...],
  providers: [...],
  imports: [
    ImageUploadComponent
  ]
});
```

In your components HTML, add the following:

```typescript
<image-upload (imageUploaded)="onImageUploaded($event)"></image-upload>
```

## Image Gallery

This component shows multiple images in a gallery carousel using the [Carousel component of ngx-bootstrap](https://valor-software.com/ngx-bootstrap/components/carousel). For the carousel to render correctly, make sure that [Bootstrap 5](https://getbootstrap.com/) is included in your dependencies.

Within your module add the standalone component to the imports:

```typescript
@NgModule({
  declarations: [...],
  providers: [...],
  imports: [
    ImageGalleryComponent
  ]
});
```

In your components HTML, add the following:

```typescript
  <image-gallery [gallery]="gallery" 
  [interval]="5000"
  [noPause]="false"
  [noWrap]="false"
  [showIndicators]="true"
  [pauseOnFocus]="false">
```

All attributes expect the gallery are optional.

* **gallery** is a *GalleryImages* object containing an *images* property with the paths to the images.
* **interval** is the interval in milliseconds for auto changing images. A negative or zero value disables auto changing.
* **noPause** Boolean whether users can pause the carousel.
* **noWrap** Boolean whether the carousel wraps around.
* **showIndicators** Boolean whether indicators for manual navigation are shown.
* **pauseOnFocus** Boolean whether the carousel can be paused on focus.
