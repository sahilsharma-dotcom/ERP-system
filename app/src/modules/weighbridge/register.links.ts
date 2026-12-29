// Owned by the weighbridge module (ticket 12): the Scrap receipt's weighing creates its linked weigh slip.
import { on } from '@/lib/events';
import { onScrapWeighed } from './scrapFlow';

on('scrap.statusChanged', ({ receiptId, status }) => onScrapWeighed(receiptId, status));
