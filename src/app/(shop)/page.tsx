import { CategoryShowcase, FeaturedProducts, HomeHero, PromoBanners, ShopTheLook } from "@/components/sections/home";

export default function HomePage() {
  return (
    <>
      <HomeHero />
      <CategoryShowcase />
      <PromoBanners />
      <FeaturedProducts />
      <ShopTheLook />
    </>
  );
}
