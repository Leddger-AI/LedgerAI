import { lazy } from 'react';

const load = () => import('./LandingPage.jsx');

/** The front page is loaded on its own, so the other pages do not have to carry it. */
export const front = { Page: lazy(load) };

/** Loads it before anything is drawn. main.jsx needs that to take over the page from the build instead of drawing it again. */
export const loadFront = async () => { front.Page = (await load()).default; };
