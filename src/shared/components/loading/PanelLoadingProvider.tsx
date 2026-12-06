import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";

type LoadingOverlayProps = {
  loading: boolean;
  onComplete: () => void;
};

const LoadingContext = createContext<((delta: 1 | -1) => void) | null>(null);

export function PanelLoadingProvider({
  children,
  renderOverlay,
  showOnMount = false,
}: {
  children: ReactNode;
  renderOverlay: (props: LoadingOverlayProps) => ReactNode;
  showOnMount?: boolean;
}) {
  const [{ pending, visible }, setLoading] = useState({
    pending: 0,
    visible: showOnMount,
  });

  const [changePending] = useState(() => (delta: 1 | -1) => {
    setLoading((current) => ({
      pending: current.pending + delta,
      visible: current.visible || delta === 1,
    }));
  });

  function completeCycle() {
    setLoading((current) =>
      current.pending === 0 && current.visible
        ? { ...current, visible: false }
        : current,
    );
  }

  return (
    <LoadingContext.Provider value={changePending}>
      {children}
      {visible && renderOverlay({ loading: pending > 0, onComplete: completeCycle })}
    </LoadingContext.Provider>
  );
}

export function usePanelLoading(loading: boolean) {
  const changePending = useContext(LoadingContext);

  useLayoutEffect(() => {
    if (!loading || !changePending) return;

    changePending(1);
    return () => changePending(-1);
  }, [loading, changePending]);
}