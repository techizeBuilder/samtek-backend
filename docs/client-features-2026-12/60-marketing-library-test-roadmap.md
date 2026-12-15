# Feature 60: the Marketing Library, browser test steps (dev test-1)
Reload the app and sign in again. **Marketing Head:** testmarketinghead@gmail.com

## Slice 1
| # | Do | You should see |
|---|---|---|
| 1 | Open Marketing → **Library** | The page, with "All files" and "By product". No "Upload Content" in the menu |
| 2 | By product → open **Aata machine** | "Main photo (quotation): set from the Product Master" with its photo |
| 3 | Add files → Photo → choose 2 photos → Save | Both show on the product, unmarked |
| 4 | On one: **Make it the main photo (quotation)** | It gets the star; the earlier photo is now in the list too |
| 5 | As Sales: a quotation with Aata machine | The new photo |
| 6 | Add files → Brochure → a PDF; make it the current brochure | Star; Sales → Marketing Content can download it |
| 7 | Add files → Video → a YouTube link | A link card; opens YouTube. Made the current video: Sales' Video button opens it |
| 8 | Add files → Certificate → **General** | Under All files → type "General" |
| 9 | Delete the main photo | Asks which comes next, or none |
| 10 | Product Master: change the machine's photo; back to the Library | "set from the Product Master" again |
| 11 | Edit a file's title, tags and products | Saved; the search finds it |

## Slice 2: approval
There is no Marketing Employee on dev yet: make one first (Company Admin or HR), with Marketing → Library (View, Edit) and Upload (View, Add).

| # | Sign in as | Do | You should see |
|---|---|---|---|
| 12 | Marketing Employee | Library → Add a photo for a product | It is under "Waiting for approval", not in All files |
| 13 | Marketing Head | The bell → the file | The photo with Approve / Send back |
| 14 | Marketing Head | Send back with a comment | The employee gets a bell, and sees the comment on the file |
| 15 | Marketing Employee | Change the file → Send for approval | Waiting again |
| 16 | Marketing Head | Approve | It is in All files and can be made the main photo |
| 17 | Marketing Head | Add a photo, then a brochure | The photo is approved at once; the brochure waits for the Company Admin |
| 18 | Company Admin (rahulpramanik007007@gmail.com) | Dashboard → "Marketing files" | Opens Marketing Library → Waiting for approval; approve the brochure |
| 19 | Company Admin | "Also need your approval": tick Certificate, Save | Kept after a reload; put it back |
| 20 | Marketing Head | The megaphone on an approved file → Instagram, today, a link | "Posted: Instagram …" on the card |

## Log
- **15 Dec, by script on the user's word** (`_f60_steps.mjs` in the kit), through the running server on test-1, on the product Aata machine. **30 checks, all passed.** The look (menu, stars, cards, Sales' buttons, the megaphone) is screen-only: browser test later.
  - **Slice 1:** the list; Aata machine's main photo comes from the Product Master (sent as "outside"); 2 photos by the Head approved at once; marking one makes it the product's photo, and the earlier one is kept as "photo used before"; a brochure (the Head's waits for the CA, approved) made current, its address opens; a YouTube link made the current video; a General certificate; deleting the main photo → 409 "It is the main photo of Aata machine. Pick which file comes next, or none.", then with the next one; a new Product Master photo shows as "from the Product Master"; title / tags / products edited, the search finds it.
  - **Slice 2:** the employee's photo waits for the Head, not in All files, its address 403 without signing in; the Head's bell "Marketing file waiting for approval" (link /marketing/library?tab=approval); send back needs a comment ("Say what has to change."), the employee's bell "Marketing file sent back"; replaced and sent again; approved → public folder, can be the main photo; the Head's photo at once, brochure to the CA; the CA's dashboard "Marketing files" 1, approved; Certificate ticked and kept, put back; posted on Instagram with the link.
  - **Put back:** Aata machine's photo / brochure / video exactly (its own photo file untouched), the CA's list, the employee's ticks. Removed every library record made and the uploaded test files (the upload folders hold only the product's own photo). **The ZZ Marketing Employee removed** with its 7 bells.
  - **My script's mistakes, not the app's:** the page's words searched in the server's answer, a link sent as "link" (the page sends "url"), the old photo used as the "new" Product Master photo.
