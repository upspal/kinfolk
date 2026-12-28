import { Redirect } from 'expo-router';

/** A mistyped or old address leads home, or to the front page for someone who is not signed in. */
export default function NotFound() { return <Redirect href="/" />; }
