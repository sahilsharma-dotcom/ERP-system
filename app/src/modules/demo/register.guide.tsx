// S-B2 guided demo mode: the floating guide (shell slot) and its event ticks. Auto-loaded by src/app/bootstrap.ts.
import { registerShellSlot } from '@/app/shell.registry';
import { DemoGuide } from './guide/DemoGuide';
import { installGuideTicks } from './guide/service';

registerShellSlot({ id: 'demo.guide', slot: 'floating', component: DemoGuide });
installGuideTicks();
