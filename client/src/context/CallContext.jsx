
import useCall from "../hooks/useCall";
import {
  CallContext,
} from "./callContextState";

export function CallProvider({ children }) {
  const callControls = useCall();

  return (
    <CallContext.Provider value={callControls}>
      {children}
    </CallContext.Provider>
  );
}

