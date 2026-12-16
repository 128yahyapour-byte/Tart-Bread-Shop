-- One verified product review per purchased product on a delivered order.
create unique index if not exists idx_product_reviews_verified_order
  on product_reviews(product_id, customer_id, order_id)
  where product_id is not null and customer_id is not null and order_id is not null;
create index if not exists idx_product_reviews_public
  on product_reviews(product_id, status, created_at desc);
create index if not exists idx_blog_posts_public
  on blog_posts(status, published_at desc);
