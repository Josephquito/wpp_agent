// src/modules/chat-history/chat-events.service.ts
import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';

/** Aviso ligero de que cambió algo en un chat; quien escuche decide qué consultar. */
export interface ChatEvento {
  tipo: 'mensaje' | 'estado';
  contactoId: number;
  wamid: string;
}

@Injectable()
export class ChatEventsService {
  private readonly subject = new Subject<ChatEvento>();
  readonly eventos$ = this.subject.asObservable();

  emitir(e: ChatEvento) {
    this.subject.next(e);
  }
}
