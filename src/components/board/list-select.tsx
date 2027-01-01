import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { shallowEqual, useBoard } from "./board-provider";
import { orderedLists } from "./board-state";

/** Pick one of the board's lists. Extra props go to the button that opens it. */
export function ListSelect({
  value,
  onChange,
  ...props
}: Omit<React.ComponentProps<typeof SelectTrigger>, "value" | "onChange"> & {
  value: string | undefined;
  onChange: (listId: string) => void;
}) {
  const lists = useBoard(orderedLists, shallowEqual);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger {...props}>
        <SelectValue placeholder="Pick a list" />
      </SelectTrigger>
      <SelectContent>
        {lists.map((list) => (
          <SelectItem key={list.id} value={list.id}>
            {list.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
