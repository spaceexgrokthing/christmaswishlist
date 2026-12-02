# Christmas list

A no-build wishlist made with plain HTML, CSS, and JavaScript. The list currently contains eight real Amazon gifts with direct purchase links and product thumbnails. Prices are estimates from the listings when added and may change; verify them on Amazon before purchasing. Product images load from Amazon's image CDN.

## Run it locally

The page fetches `wishlist.json`, so serve this folder over HTTP instead of opening `index.html` directly:

```sh
python -m http.server 8000
```

Open `http://localhost:8000`.

## Publish free with GitHub Pages

1. In this repository, open **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save.
3. GitHub Pages will provide a public HTTPS link after deployment finishes.

There is no build step, backend, paid service, or secret to configure.

## Editing and publishing your wishes

1. The three-dot button beside the title only copies the public page URL.
2. To manage the list, open the site with `?manage=1` appended to its URL. Select **List tools**, then choose **Manage list** to edit.
3. Choose **+ Add a gift** or use a card’s pencil button. Search a title first for a book, album, or film; review the catalog result, then update any fields and paste the direct retailer product link.
4. Changes save in the current browser with `localStorage`.
5. To update the public list, choose **Export list** in the management panel. Replace `wishlist.json` in your GitHub repository with the downloaded file. GitHub Pages republishes it automatically.

Use **Import list** to load an exported file on another device. The `?manage=1` route is not access-controlled, and browser edits affect only that visitor’s own browser; there is no server-side admin or shared database in a static HTML/CSS/JS site.

Cards with a direct HTTP(S) product link open that product page in a new tab. When the exact product URL is not available, a card with a retailer website links to that retailer's storefront instead; the external-link icon beside the retailer name indicates where it goes. Those storefront links are not direct product pages.

## Product lookup limitations

The lookup uses the free Google Books and iTunes Search APIs without an API key. It works best for books and select music/media; it is not a general shopping search engine. It fills only fields returned by those catalogs, and leaves missing prices, images, or direct purchase links blank. For other products, enter details manually. Search results are cached in that browser for one hour.
