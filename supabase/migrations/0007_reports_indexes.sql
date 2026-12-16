-- Supporting indexes for date-bounded report queries and paid order item aggregation.
create index if not exists idx_orders_report_created_payment
  on orders(created_at, payment_status);

create index if not exists idx_order_items_report_order_product
  on order_items(order_id, product_id);
