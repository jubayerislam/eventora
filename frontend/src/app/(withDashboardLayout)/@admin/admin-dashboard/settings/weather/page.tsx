import type { Metadata } from "next";
import WeatherSettingsManager from "@/components/module/weather/WeatherSettingsManager";

export const metadata: Metadata = { title: "Sea-safety settings", robots: { index: false } };

const AdminWeatherSettingsPage = () => <WeatherSettingsManager />;

export default AdminWeatherSettingsPage;
