import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";

function StartRideZoom({
  rideStarted,
  currentRider,
}) {
  const map = useMap();

  const hasZoomedRef =
    useRef(false);

  useEffect(() => {
    if (!rideStarted) {
      return;
    }

    if (hasZoomedRef.current) {
      return;
    }

    if (!currentRider) {
      return;
    }

    const latitude =
      Number(currentRider.latitude);

    const longitude =
      Number(currentRider.longitude);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      return;
    }

    if (
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return;
    }

    hasZoomedRef.current = true;

    map.flyTo(
      [latitude, longitude],
      17,
      {
        animate: true,
        duration: 1.2,
        easeLinearity: 0.25,
      }
    );
  }, [
    rideStarted,
    currentRider,
    map,
  ]);

  return null;
}

export default StartRideZoom;