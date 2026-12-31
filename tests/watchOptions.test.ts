import { expect, it } from 'vitest';
import { toWatchOptions } from '../src/utils/watchOptions';

const names = (...all: string[]) => all.map(provider_name => ({ provider_name }));

it('tells where to stream a title in Chile, without repeating the plans with ads', () => {
  expect(toWatchOptions({ results: {
    US: { flatrate: names('Hulu') },
    CL: {
      flatrate: names('Netflix', 'Netflix Standard with Ads', 'Amazon Prime Video', 'Amazon Prime Video with Ads', 'Disney Plus'),
      ads: names('Pluto TV'),
      rent: names('Apple TV Store', 'Amazon Prime Video'),
      buy: names('Apple TV Store', 'Google Play Movies'),
    },
  } })).toEqual({
    stream: ['Netflix', 'Amazon Prime Video', 'Disney Plus', 'Pluto TV'],
    rent: ['Apple TV Store', 'Google Play Movies'],
  });
});

it('nowhere in Chile is an answer, and no data is not', () => {
  expect(toWatchOptions({ results: { US: { flatrate: names('Hulu') } } })).toEqual({ stream: [], rent: [] });
  expect(toWatchOptions(undefined)).toBeNull();
  expect(toWatchOptions({})).toBeNull();
});
