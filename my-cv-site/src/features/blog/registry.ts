import type { BlogPost } from "./types";
import { meta as folderStructureMeta, Body as FolderStructureBody } from "./components/FolderStructurePost";
import { meta as architectureMeta, Body as ArchitectureBody } from "./components/ArchitecturePost";
import { meta as unitTestingMeta, Body as UnitTestingBody } from "./components/UnitTestingPost";
import { meta as seoMeta, Body as SeoBody } from "./components/SeoPost";
import { meta as routingMeta, Body as RoutingBody } from "./components/RoutingPost";
import { meta as hexagonalCSharpMeta, Body as HexagonalCSharpBody } from "./components/HexagonalCSharpPost";
import { meta as hexagonalKotlinMeta, Body as HexagonalKotlinBody } from "./components/HexagonalKotlinPost";
import { meta as hexagonalJavaMeta, Body as HexagonalJavaBody } from "./components/HexagonalJavaPost";
import { meta as cutOverMeta, Body as CutOverBody } from "./components/CutOverPost";
import { meta as graphQLContractMeta, Body as GraphQLContractBody } from "./components/GraphQLContractPost";
import { meta as rxjsSignalsMeta, Body as RxjsSignalsBody } from "./components/RxjsSignalsPost";
import { meta as csharpApiMeta, Body as CsharpApiBody } from "./components/CsharpApiPost";
import { meta as accessibilityMeta, Body as AccessibilityBody } from "./components/AccessibilityPost";
import { meta as javaApiMeta, Body as JavaApiBody } from "./components/JavaApiPost";
import { meta as kotlinApiMeta, Body as KotlinApiBody } from "./components/KotlinApiPost";
import { meta as dockerApisMeta, Body as DockerApisBody } from "./components/DockerApisPost";
import { meta as stateWithoutStoreMeta, Body as StateWithoutStoreBody } from "./components/StateWithoutStorePost";
import { meta as sessionsAndJwtMeta, Body as SessionsAndJwtBody } from "./components/SessionsAndJwtPost";
import { meta as federationMeta, Body as FederationBody } from "./components/FederationPost";
import { meta as apolloAcrossStackMeta, Body as ApolloAcrossStackBody } from "./components/ApolloAcrossStackPost";
import { meta as restAndGraphQLMeta, Body as RestAndGraphQLBody } from "./components/RestAndGraphQLPost";
import { meta as smartEnergySteeringMeta, Body as SmartEnergySteeringBody } from "./components/SmartEnergySteeringPost";
import { meta as vueFolderStructureMeta, Body as VueFolderStructureBody } from "./components/VueFolderStructurePost";

const POSTS: BlogPost[] = [
  { ...folderStructureMeta, track: "frontend", service: "frontend", Body: FolderStructureBody },
  { ...architectureMeta, track: "frontend", service: "frontend", Body: ArchitectureBody },
  { ...unitTestingMeta, track: "frontend", service: "frontend", Body: UnitTestingBody },
  { ...seoMeta, track: "frontend", service: "frontend", Body: SeoBody },
  { ...routingMeta, track: "frontend", service: "frontend", Body: RoutingBody },
  { ...hexagonalCSharpMeta, track: "backend", service: "fullstack", Body: HexagonalCSharpBody },
  { ...hexagonalKotlinMeta, track: "backend", service: "fullstack", Body: HexagonalKotlinBody },
  { ...hexagonalJavaMeta, track: "backend", service: "fullstack", Body: HexagonalJavaBody },
  { ...cutOverMeta, track: "fullstack", service: "frontend", Body: CutOverBody },
  { ...graphQLContractMeta, track: "fullstack", service: "fullstack", Body: GraphQLContractBody },
  { ...rxjsSignalsMeta, track: "frontend", service: "consulting", Body: RxjsSignalsBody },
  { ...csharpApiMeta, track: "backend", service: "fullstack", Body: CsharpApiBody },
  { ...accessibilityMeta, track: "frontend", service: "designSystems", Body: AccessibilityBody },
  { ...javaApiMeta, track: "backend", service: "fullstack", Body: JavaApiBody },
  { ...kotlinApiMeta, track: "backend", service: "fullstack", Body: KotlinApiBody },
  { ...dockerApisMeta, track: "fullstack", service: "fullstack", Body: DockerApisBody },
  { ...stateWithoutStoreMeta, track: "frontend", service: "frontend", Body: StateWithoutStoreBody },
  { ...sessionsAndJwtMeta, track: "fullstack", service: "fullstack", Body: SessionsAndJwtBody },
  { ...federationMeta, track: "backend", service: "fullstack", Body: FederationBody },
  { ...apolloAcrossStackMeta, track: "fullstack", service: "fullstack", Body: ApolloAcrossStackBody },
  { ...restAndGraphQLMeta, track: "fullstack", service: "fullstack", Body: RestAndGraphQLBody },
  { ...smartEnergySteeringMeta, track: "fullstack", service: "fullstack", Body: SmartEnergySteeringBody },
  { ...vueFolderStructureMeta, track: "fullstack", service: "fullstack", Body: VueFolderStructureBody },
];

const featuredFirst = (first: BlogPost, second: BlogPost) => Number(second.featured ?? false) - Number(first.featured ?? false);

export const BLOG_POSTS: BlogPost[] = [...POSTS].sort(
  (first, second) => featuredFirst(first, second) || second.publishedDate.localeCompare(first.publishedDate)
);

export function getPostBySlug(slug: string): BlogPost | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}
