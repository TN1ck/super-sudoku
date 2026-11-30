import * as React from "react";

export type SearchParams = object;

export interface RouterLocation {
  pathname: string;
  search: Record<string, string>;
}

export interface NavigateOptions {
  to: string;
  search?: SearchParams;
  replace?: boolean;
}

interface RouterContextValue {
  location: RouterLocation;
  navigate: (options: NavigateOptions) => void;
}

function normalizePathname(rawPath: string): string {
  if (!rawPath) {
    return "/";
  }
  return rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
}

export function buildHashHref(to: string, search?: SearchParams): string {
  const pathname = normalizePathname(to);
  if (!search) {
    return `#${pathname}`;
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (value !== undefined && value !== null) {
      params.set(key, String(value));
    }
  }
  const serialized = params.toString();
  return serialized ? `#${pathname}?${serialized}` : `#${pathname}`;
}

function parseHashLocation(hash: string): RouterLocation {
  const withoutHash = hash.startsWith("#") ? hash.slice(1) : hash;
  const queryIndex = withoutHash.indexOf("?");
  const rawPath = queryIndex === -1 ? withoutHash : withoutHash.slice(0, queryIndex);
  const searchStr = queryIndex === -1 ? "" : withoutHash.slice(queryIndex + 1);

  return {
    pathname: normalizePathname(rawPath),
    search: Object.fromEntries(new URLSearchParams(searchStr)),
  };
}

function readWindowLocation(): RouterLocation {
  if (typeof window === "undefined") {
    return {pathname: "/", search: {}};
  }
  return parseHashLocation(window.location.hash);
}

const RouterContext = React.createContext<RouterContextValue | null>(null);

export const RouterProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [location, setLocation] = React.useState<RouterLocation>(readWindowLocation);

  React.useEffect(() => {
    const syncLocation = () => {
      setLocation(readWindowLocation());
    };
    window.addEventListener("hashchange", syncLocation);
    window.addEventListener("popstate", syncLocation);
    return () => {
      window.removeEventListener("hashchange", syncLocation);
      window.removeEventListener("popstate", syncLocation);
    };
  }, []);

  const navigate = React.useCallback(({to, search, replace = false}: NavigateOptions) => {
    if (typeof window === "undefined") {
      return;
    }
    const nextHash = buildHashHref(to, search);
    const nextUrl = `${window.location.pathname}${window.location.search}${nextHash}`;
    if (replace) {
      window.history.replaceState(null, "", nextUrl);
    } else {
      window.history.pushState(null, "", nextUrl);
    }
    setLocation(parseHashLocation(nextHash));
  }, []);

  const value = React.useMemo(() => ({location, navigate}), [location, navigate]);

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
};

function useRouterContext(): RouterContextValue {
  const ctx = React.useContext(RouterContext);
  if (!ctx) {
    throw new Error("Router hooks must be used within a RouterProvider");
  }
  return ctx;
}

export function useLocation(): RouterLocation {
  return useRouterContext().location;
}

export function useNavigate(): (options: NavigateOptions) => void {
  return useRouterContext().navigate;
}

export interface LinkProps extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  to: string;
  search?: SearchParams;
  replace?: boolean;
}

export const Link: React.FC<LinkProps> = ({to, search, replace, onClick, target, children, ...props}) => {
  const navigate = useNavigate();
  const href = buildHashHref(to, search);

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      (target && target !== "_self") ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    ) {
      return;
    }
    event.preventDefault();
    navigate({to, search, replace});
  };

  return (
    <a href={href} target={target} onClick={handleClick} {...props}>
      {children}
    </a>
  );
};
