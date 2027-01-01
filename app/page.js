import { getData } from "../lib/db";
import Tabs from "./Tabs";
export const dynamic = "force-dynamic";
export default async function Page() {
  const data = await getData();
  return <Tabs data={data} />;
}
