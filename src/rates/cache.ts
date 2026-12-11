import { getItem, setItem } from '../storage';
import type { RateSnapshot } from './providers';

const KEY = 'rates-v1';

export const loadCachedRates = () => getItem<RateSnapshot>(KEY);
export const saveCachedRates = (s: RateSnapshot) => setItem(KEY, s);
