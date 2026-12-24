// The phone can start MOTION in the background to hand over GPS positions. No screen is
// drawn then, so what receives them has to be loaded here and not by a screen.
import 'expo-router/entry';
import './src/device/gpsTask';
import './src/record';
