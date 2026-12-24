import { afterAll } from 'vitest';
import { closeAllDbs } from './harness';

afterAll(closeAllDbs);
