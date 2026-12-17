-- dd_0044c: حماية سعر السفري المربوط بالدولار أيضاً
create or replace trigger menu_items_guard_usd
  before update of price, price_out on cafe.menu_items
  for each row when ((old.price is distinct from new.price) or (old.price_out is distinct from new.price_out))
  execute function cafe_private.guard_usd_price();
