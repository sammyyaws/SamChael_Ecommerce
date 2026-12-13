import { CategoryShowcase, FeaturedProducts, Hero, ShopTheLook } from "@/components/sections/home";
import { homeContent } from "@/data/mock";

export default function HomePage() {
  return (
    <>
      <Hero {...homeContent.hero} />
      <CategoryShowcase />
      <FeaturedProducts />
      <ShopTheLook />
    </>
  );
}
