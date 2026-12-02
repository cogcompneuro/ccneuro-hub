# Parked pages

Pages kept for later but left off the site. The underscore makes `_parked` a private folder,
so Next.js does not route or build anything in it.

- `careers/`: find researchers by interest, and labs' pages about joining
- `resources/`: courses, books and graduate-school guides from BCOM

Both read `src/lib/resources.ts` and `src/data/bcom-resources.json`, which stay in place.

To bring a page back:

1. Move its folder up to `src/app/` (for example `src/app/_parked/careers` to `src/app/careers`).
2. Add it to `navItems` in `src/app/components/Navigation.tsx`. Its icon is still there.
3. For Careers, restore the "Joining the lab" link on researcher profiles
   (`joiningPage()` from `@/lib/resources`, in `src/app/researchers/[id]/page.tsx`) and the
   "Find people by research interest" link on the People page (`src/app/researchers/page.tsx`).
4. Add the page back to the README's table of pages.
