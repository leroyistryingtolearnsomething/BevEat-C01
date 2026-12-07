// Kid's favourite dishes, saved in this browser (localStorage) with one list per child,
// so siblings sharing a tablet keep their own. Just dish ids, newest first.
export const MAX_FAVS = 12;

// the child id is inside the login token
function childIdFrom(token) {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part)).id;
  } catch {
    return null;
  }
}

const keyFor = (token) => `kiddyeats.favs.${childIdFrom(token)}`;

// add or take out one dish, returns a NEW list
export function toggleFav(ids, itemId) {
  if (ids.includes(itemId)) return ids.filter((id) => id !== itemId);
  return [itemId, ...ids].slice(0, MAX_FAVS);
}

export function loadFavs(token) {
  try {
    const ids = JSON.parse(localStorage.getItem(keyFor(token)));
    return Array.isArray(ids) ? ids.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

export function saveFavs(token, ids) {
  try {
    localStorage.setItem(keyFor(token), JSON.stringify(ids));
  } catch {
    // storage blocked, favourites just won't stick
  }
}
