import {
  Component,
  EventEmitter,
  Input,
  Output
} from '@angular/core';
import { CommonModule } from '@angular/common';

import { ModalComponent } from '../modal/modal.component';
import { ButtonComponent } from '../button/button.component';

export type ConfirmDialogType =
  | 'primary'
  | 'success'
  | 'warning'
  | 'error';

@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [
    CommonModule,
    ModalComponent,
    ButtonComponent
  ],
  templateUrl: './confirm-dialog.component.html',
  styleUrls: ['./confirm-dialog.component.css']
})
export class ConfirmDialogComponent {

  @Input()
  visible = false;

  @Input()
  title = 'Confirmar acción';

  @Input()
  message = '¿Deseas continuar?';

  @Input()
  confirmLabel = 'Confirmar';

  @Input()
  cancelLabel = 'Cancelar';

  @Input()
  confirmType: ConfirmDialogType = 'primary';

  @Input()
  icon = 'ti ti-alert-triangle';

  @Input()
  loading = false;

  @Input()
  width = '420px';

  @Output()
  confirm = new EventEmitter<void>();

  @Output()
  cancel = new EventEmitter<void>();

  onConfirm(): void {
    if (this.loading) return;
    this.confirm.emit();
  }

  onCancel(): void {
    if (this.loading) return;
    this.cancel.emit();
  }
}
