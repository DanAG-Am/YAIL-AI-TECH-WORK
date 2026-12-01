import base64
import json
import re
import unittest
from pathlib import Path
from unittest.mock import patch

import app

ROOT = Path(app.__file__).resolve().parent


class FakeResponse:
    def __init__(self, value):
        self.value = json.dumps(value).encode("utf-8")

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def read(self):
        return self.value


class PromptTests(unittest.TestCase):
    def test_legal_prompt_is_grounded_in_supplied_public_source(self):
        prompt = app.build_prompt(
            "legal-faq",
            {
                "jurisdiction": "País de prueba",
                "question": "¿Qué indica este texto?",
                "source_name": "Norma pública",
                "source_url": "https://example.org/norma",
                "source_text": "El permiso se solicita ante la oficina local.",
            },
        )
        self.assertIn("https://example.org/norma", prompt)
        self.assertIn("únicamente con información", prompt)
        self.assertIn("No inventes normas", prompt)

    def test_legal_prompt_requires_source_material(self):
        with self.assertRaisesRegex(app.RequestError, "source_text"):
            app.build_prompt(
                "legal-faq",
                {
                    "jurisdiction": "País de prueba",
                    "question": "¿Qué indica este texto?",
                    "source_name": "Norma pública",
                    "source_url": "https://example.org/norma",
                    "source_text": "",
                },
            )

    def test_opportunity_prompt_requires_no_invented_eligibility(self):
        prompt = app.build_prompt(
            "opportunity-matcher",
            {"profile": "Interés en emprendimiento", "opportunities": "Programa | https://example.org"},
        )
        self.assertIn("No inventes fechas, requisitos", prompt)
        self.assertIn("https://example.org", prompt)

    def test_assistant_uses_installed_local_model(self):
        fields = {
            "business_type": "Tienda",
            "digital": "WhatsApp",
            "sales": "Registro manual",
            "finances": "Cuaderno",
            "operations": "Sin control formal de inventario",
            "priority": "Ordenar las finanzas",
        }
        with patch(
            "app.urlopen",
            side_effect=[
                FakeResponse({"models": [{"name": "qwen2.5:3b"}]}),
                FakeResponse({"response": "Tres acciones de prueba."}),
            ],
        ) as mocked_urlopen:
            answer = app.assistant_answer("business-readiness", fields)

        self.assertEqual(answer, "Tres acciones de prueba.")
        generation_request = mocked_urlopen.call_args_list[1].args[0]
        generation_body = json.loads(generation_request.data.decode("utf-8"))
        self.assertEqual(generation_body["model"], "qwen2.5:3b")
        self.assertFalse(generation_body["stream"])

    def test_content_and_supplier_prompts_are_tied_to_user_facts(self):
        content = app.build_prompt(
            "content-clinic",
            {
                "business": "Panadería",
                "platform": "Instagram",
                "audience": "Vecindario",
                "voice": "Cercana",
                "offer": "Pan de masa madre",
                "facts": "Horneado cada mañana",
            },
        )
        supplier = app.build_prompt(
            "supplier-readiness",
            {
                "sector": "Alimentos",
                "buyer_requirements": "Entregas con etiqueta",
                "current_practices": "Etiquetado manual",
                "priority": "Revisar etiquetas",
            },
        )
        self.assertIn("no inventes precios", content)
        self.assertIn("Entregas con etiqueta", supplier)
        self.assertIn("no inventes certificaciones", supplier)

    def test_community_prompt_preserves_anonymity_and_limitations(self):
        prompt = app.build_prompt(
            "community-map",
            {
                "reports": json.dumps([
                    {"area": "Zona norte", "note": "Falta iluminación."},
                    {"area": "Zona norte", "note": "Cruce oscuro."},
                ]),
            },
        )
        self.assertIn("no como una encuesta representativa", prompt)
        self.assertIn("No infieras identidad", prompt)
        with self.assertRaisesRegex(app.RequestError, "entre 2 y 50"):
            app.build_prompt(
                "community-map",
                {"reports": json.dumps([{"area": "", "note": "Una sola voz"}])},
            )

    def test_inventory_threshold_uses_the_disclosed_rule(self):
        fields = {
            "product": "Harina", "unit": "kg",
            "week_1": "7", "week_2": "14", "week_3": "21", "week_4": "28",
            "on_hand": "40", "lead_days": "14",
        }
        estimate = app.inventory_estimate(app.validate_fields("inventory-pilot", fields))
        self.assertEqual(estimate["weekly_average"], 17.5)
        self.assertEqual(estimate["lead_demand"], 35)
        self.assertEqual(estimate["reorder_point"], 53)
        with self.assertRaisesRegex(app.RequestError, "días enteros"):
            app.validate_fields("inventory-pilot", {**fields, "lead_days": "2.5"})

    def test_impact_summary_does_not_infer_causation(self):
        fields = {
            "program": "Piloto", "participants": "20", "completed": "10",
            "businesses": "8", "adopting": "4",
            "baseline_sales": "100", "followup_sales": "110",
        }
        prompt = app.build_prompt("impact-dashboard", fields)
        metrics = app.impact_metrics(fields)
        self.assertEqual(metrics["completion_rate"], 50)
        self.assertEqual(metrics["adoption_rate"], 50)
        self.assertEqual(metrics["sales_change_percent"], 10)
        self.assertIn("como causalidad probada", prompt)
        with self.assertRaisesRegex(app.RequestError, "no pueden superar"):
            app.validate_fields("impact-dashboard", {**fields, "completed": "21"})

    def test_civic_prompts_keep_sources_and_uncertainty_visible(self):
        notice = app.build_prompt(
            "public-notice",
            {
                "notice_name": "Talleres de verano",
                "audience": "Familias del distrito",
                "source_url": "https://example.org/aviso",
                "notice_text": "Inscripciones hasta el 20 de julio.",
            },
        )
        minutes = app.build_prompt(
            "meeting-minutes",
            {
                "meeting_type": "Mesa de movilidad",
                "meeting_date": "12 de mayo",
                "agenda": "Cruces escolares",
                "transcript": "Se propone revisar el semáforo.",
            },
        )
        media = app.build_prompt(
            "media-literacy",
            {
                "post_context": "Grupo vecinal",
                "post_text": "La avenida cerrará mañana.",
                "source_name": "Boletín municipal",
                "source_url": "https://example.org/boletin",
                "source_text": "Las obras iniciarán en agosto.",
            },
        )
        self.assertIn("No inventes plazos", notice)
        self.assertIn("por confirmar", minutes)
        self.assertIn("no se puede", media)
        self.assertIn("https://example.org/boletin", media)

    def test_consultation_responses_are_bounded_and_counted(self):
        fields = {
            "consultation_question": "¿Qué mejorarías?",
            "consultation_scope": "Consulta de junio",
            "responses": "Más luz en el cruce.\nAmpliar la acera.",
        }
        clean_fields = app.validate_fields("consultation-analysis", fields)
        prompt = app.build_prompt("consultation-analysis", fields)
        self.assertEqual(json.loads(clean_fields["responses"]), [
            "Más luz en el cruce.", "Ampliar la acera."
        ])
        self.assertIn("Respuestas recibidas (2 en total)", prompt)
        with self.assertRaisesRegex(app.RequestError, "entre 2 y 100"):
            app.validate_fields(
                "consultation-analysis",
                {**fields, "responses": "Solo una respuesta"},
            )

    def test_accessibility_photo_requires_a_valid_image_and_uses_vision_model(self):
        fields = {
            "route_context": "Cruce junto al mercado",
            "accessibility_need": "Continuidad del paso",
            "review_question": "¿Hay un obstáculo visible?",
        }
        image_bytes = b"\xff\xd8\xffphoto"
        image = "data:image/jpeg;base64," + base64.b64encode(image_bytes).decode()
        with self.assertRaisesRegex(app.RequestError, "Selecciona una foto"):
            app.assistant_answer("public-space-audit", fields)

        with (
            patch("app.installed_model", return_value=("qwen2.5vl:3b", [])),
            patch("app.ollama_request", return_value={"response": "Revisa el bordillo."}) as request,
        ):
            answer = app.assistant_answer("public-space-audit", fields, image)

        self.assertEqual(answer, "Revisa el bordillo.")
        self.assertEqual(request.call_args.args[1]["images"], [image.split(",", 1)[1]])
        with self.assertRaisesRegex(app.RequestError, "no coincide"):
            app.validate_image("public-space-audit", "data:image/jpeg;base64,ZmFrZQ==")

    def test_accessibility_photo_explains_when_vision_model_is_missing(self):
        fields = {
            "route_context": "Cruce junto al mercado",
            "accessibility_need": "Continuidad del paso",
            "review_question": "¿Hay un obstáculo visible?",
        }
        image = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xffphoto").decode()
        with patch(
            "app.ollama_request",
            return_value={"models": [{"name": "qwen2.5:3b"}]},
        ):
            with self.assertRaisesRegex(RuntimeError, "ollama pull qwen2.5vl:3b"):
                app.assistant_answer("public-space-audit", fields, image)

    def test_fifteen_implemented_pages_are_registered_and_in_spanish(self):
        projects = {
            "01-legal-faq": "legal-faq",
            "02-business-readiness": "business-readiness",
            "03-voice-to-business-plan": "voice-business-plan",
            "04-youth-opportunity-matcher": "opportunity-matcher",
            "05-legal-rights-explainer": "rights-explainer",
            "06-social-content-clinic": "content-clinic",
            "07-supplier-readiness-assistant": "supplier-readiness",
            "08-community-issue-map": "community-map",
            "09-inventory-demand-pilot": "inventory-pilot",
            "10-impact-evidence-dashboard": "impact-dashboard",
            "11-public-space-accessibility": "public-space-audit",
            "12-public-notice-accessibility": "public-notice",
            "13-public-meeting-minutes": "meeting-minutes",
            "14-civic-consultation-analysis": "consultation-analysis",
            "15-media-literacy": "media-literacy",
        }
        layouts = set()
        for directory, project in projects.items():
            with self.subTest(project=project):
                html = (ROOT / directory / "index.html").read_text(encoding="utf-8")
                self.assertIn('<html lang="es">', html)
                self.assertIn(f'data-project="{project}"', html)
                layout = re.search(r'data-layout="([^"]+)"', html)
                self.assertIsNotNone(layout)
                layouts.add(layout.group(1))
                self.assertNotRegex(html, r"<svg\b")
                self.assertNotRegex(html, r"Proyecto\s+\d+")
        self.assertEqual(len(layouts), len(projects))
        hub = (ROOT / "index.html").read_text(encoding="utf-8")
        self.assertNotRegex(hub, r">(?:0[1-9]|10)\s*[·.]")
        self.assertEqual(hub.count('class="project-card"'), 15)
        content_page = (ROOT / "06-social-content-clinic" / "index.html").read_text(encoding="utf-8")
        styles = (ROOT / "shared" / "styles.css").read_text(encoding="utf-8")
        self.assertIn("Wikimedia Commons CC BY", content_page)
        self.assertIn("aspect-ratio: 4 / 5", styles)


if __name__ == "__main__":
    unittest.main()
