import type { Mosque } from "@/db/schema";
import type { MosqueChanges } from "./mosque-fields";
import type { JamaatTimes } from "./times";
type Keys = keyof MosqueChanges;
export type Editable = Required<Omit<MosqueChanges, "times">> & { times: JamaatTimes };
/** The part of a listing that the edit form works on. */
export const toEditable = (m: Pick<Mosque, Keys>): Editable => ({
  nameEn: m.nameEn, nameUr: m.nameUr, latitude: m.latitude, longitude: m.longitude, address: m.address, phone: m.phone, website: m.website, holdsJumuah: m.holdsJumuah,
  womensSpace: m.womensSpace, womensNote: m.womensNote, parking: m.parking, wheelchair: m.wheelchair, jumuahLanguage: m.jumuahLanguage, notes: m.notes, times: m.times,
});
