import type { Route } from "next";

// Typed routes don't accept the bare path of an optional catch-all route, so these are declared once here.
export const SIGN_IN_URL = "/sign-in" as Route;
export const SIGN_UP_URL = "/sign-up" as Route;

/** A public, view-only board on the live demo that anyone can open without an account. */
export const EXAMPLE_BOARD_URL = "https://tryboardly.vercel.app/share/XcExmDsqmdG7UEslg99duAirszpyO5da";
